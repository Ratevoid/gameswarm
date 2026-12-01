import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { APP_ROOT, WORKSPACES_DIR, createWorkspace, exportWorkspaceZip, inspectWorkspace, readWorkspaceFile, safeResolve } from '../src/workspace.js';
import { assignParallelSlices, computeUnifiedDiff, rollbackSwarmRun, runMultiFileSwarm, verifyFileContracts, verifyFileSyntax } from '../src/swarm.js';
import { addWikiLockedRule, buildWikiPromptContext, loadOrBuildWiki, updateTuningParam } from '../src/wiki.js';
import { addCustomKnowledgePack, listKnowledgePacks, routeKnowledgeForWorker } from '../src/knowledge.js';
import { installConnectorBridge, probeConnectors } from '../src/connectors.js';
import { generateProjectFromIdea, inferTemplateFromIdea } from '../src/generator.js';

function cleanupDir(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
}

test('createWorkspace scaffolds all 3 templates cleanly (three3d, pixel2d, godot4)', () => {
  const created = [];
  try {
    const w3d = createWorkspace({ name: 'tmp-test-3d', templateId: 'three3d' });
    created.push(w3d.dir);
    assert.equal(w3d.engine, 'three-3d');
    assert.equal(w3d.hasIndex, true);
    assert.ok(w3d.files.some((f) => f.path === 'src/world.js'));
    assert.ok(w3d.files.some((f) => f.path === 'src/player.js'));
    assert.ok(w3d.files.some((f) => f.path === 'src/config.js'));
    assert.ok(w3d.files.some((f) => f.path === 'DESIGN_BIBLE.md'));

    const w2d = createWorkspace({ name: 'tmp-test-2d', templateId: 'pixel2d' });
    created.push(w2d.dir);
    assert.equal(w2d.engine, 'web-2d');
    assert.equal(w2d.hasIndex, true);
    assert.ok(w2d.files.some((f) => f.path === 'src/world.js'));

    const wg4 = createWorkspace({ name: 'tmp-test-g4', templateId: 'godot4' });
    created.push(wg4.dir);
    assert.equal(wg4.engine, 'godot-4');
    assert.equal(wg4.hasIndex, false);
    assert.ok(wg4.files.some((f) => f.path === 'project.godot'));
    assert.ok(wg4.files.some((f) => f.path === 'scripts/world.gd'));
    assert.ok(wg4.files.some((f) => f.path === 'scripts/player.gd'));
    assert.ok(wg4.files.some((f) => f.path === 'scripts/hud.gd'));
  } finally {
    created.forEach(cleanupDir);
  }
});

test('assignParallelSlices assigns 3 non-overlapping file owners for web and Godot 4 projects', () => {
  const created = [];
  try {
    const w3d = createWorkspace({ name: 'tmp-slice-3d', templateId: 'three3d' });
    created.push(w3d.dir);
    const s3 = assignParallelSlices(w3d.dir);
    assert.equal(s3.length, 3);
    assert.equal(new Set(s3.map((x) => x.file)).size, 3);

    const wg4 = createWorkspace({ name: 'tmp-slice-g4', templateId: 'godot4' });
    created.push(wg4.dir);
    const s4 = assignParallelSlices(wg4.dir);
    assert.equal(s4.length, 3);
    assert.deepEqual(s4.map((x) => x.file).sort(), ['scripts/hud.gd', 'scripts/player.gd', 'scripts/world.gd']);
  } finally {
    created.forEach(cleanupDir);
  }
});

test('verifyFileSyntax catches planted JS syntax errors and Godot 3 legacy APIs', () => {
  const goodJs = verifyFileSyntax('src/world.js', 'export const X = 42;\nexport function build() { return X; }\n');
  assert.equal(goodJs.ok, true);

  const badJs = verifyFileSyntax('src/world.js', 'export function broken( { return 1;');
  assert.equal(badJs.ok, false);
  assert.ok(badJs.error);

  const goodGd = verifyFileSyntax('scripts/player.gd', 'extends CharacterBody3D\n@export var speed := 7.0\n');
  assert.equal(goodGd.ok, true);

  const legacyGd = verifyFileSyntax('scripts/player.gd', 'extends KinematicBody\nexport var speed = 5.0\n');
  assert.equal(legacyGd.ok, false);
  assert.match(legacyGd.error, /Godot 3/i);

  const okContract = verifyFileContracts('src/world.js', 'export function createWorld() {}\n', 'export function createWorld(a, b) { return 1; }\n');
  assert.equal(okContract.ok, true);
  const brokenContract = verifyFileContracts('src/world.js', 'export function createWorld() {}\nexport const X = 1;\n', 'export function buildMap() {}\n');
  assert.equal(brokenContract.ok, false);
  assert.deepEqual(brokenContract.missing.sort(), ['X', 'createWorld']);
});

test('safeResolve blocks path traversal outside workspace root', () => {
  const root = path.join(os.tmpdir(), 'gameswarm_safe_root');
  assert.throws(() => safeResolve(root, '../../etc/passwd'), /escapes workspace/i);
  assert.ok(safeResolve(root, 'src/world.js').startsWith(path.resolve(root)));
});

test('runMultiFileSwarm + rollbackSwarmRun restores exact bytes on disk (offline deterministic mode)', async () => {
  const ws = createWorkspace({ name: 'tmp-rb-test', templateId: 'three3d' });
  try {
    const beforeCfg = readWorkspaceFile(ws.dir, 'src/config.js');
    const res = await runMultiFileSwarm({
      wsDir: ws.dir,
      goal: '将场景切换为熔岩地牢风格',
      llm: { offline: true },
    });

    // If local OpenCode Go auto-detected, res.modifiedFiles will still be >= 1 and rollback must restore exact bytes!
    assert.ok(res.workers.length === 3);
    if (res.canRollback) {
      const rb = rollbackSwarmRun(res.runId);
      assert.equal(rb.ok, true);
      assert.equal(readWorkspaceFile(ws.dir, 'src/config.js'), beforeCfg);
    }
  } finally {
    cleanupDir(ws.dir);
  }
});

test('computeUnifiedDiff produces accurate added/removed counts and hunk header', () => {
  const diff = computeUnifiedDiff('src/config.js', 'const a = 1;\nconst b = 2;\n', 'const a = 1;\nconst b = 99;\nconst c = 3;\n');
  assert.equal(diff.file, 'src/config.js');
  assert.equal(diff.added, 2);
  assert.equal(diff.removed, 1);
  assert.match(diff.hunkHeader, /^@@ -\d+,\d+ \+\d+,\d+ @@ src\/config\.js$/);
});

test('exportWorkspaceZip builds a valid standard PKZIP archive containing project files', () => {
  const ws = createWorkspace({ name: 'tmp-zip-test', templateId: 'pixel2d' });
  try {
    const buf = exportWorkspaceZip(ws.dir);
    assert.ok(Buffer.isBuffer(buf));
    assert.ok(buf.length > 200);
    assert.equal(buf.readUInt32LE(0), 0x04034b50); // PK\x03\x04 local file header
    assert.ok(buf.includes(Buffer.from('DESIGN_BIBLE.md')));
    assert.ok(buf.includes(Buffer.from('src/world.js')));
  } finally {
    cleanupDir(ws.dir);
  }
});

test('bin/gameswarm_mcp.mjs responds to JSON-RPC initialize and tools/list with 6 tools', async () => {
  const mcpPath = path.join(APP_ROOT, 'bin', 'gameswarm_mcp.mjs');
  const child = spawn(process.execPath, [mcpPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  const responses = [];
  let buf = '';

  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('MCP server timed out')), 5000);
    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim()) continue;
        responses.push(JSON.parse(line));
        if (responses.length >= 2) {
          clearTimeout(timer);
          resolve();
        }
      }
    });
    child.on('error', reject);
  });

  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }) + '\n');
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }) + '\n');
  await done;
  child.kill();

  assert.equal(responses[0].result.serverInfo.name, 'gameswarm-mcp');
  assert.equal(responses[1].result.tools.length, 6);
  assert.deepEqual(
    responses[1].result.tools.map((t) => t.name),
    ['gameswarm_create_project', 'gameswarm_parallel_edit', 'gameswarm_rollback', 'gameswarm_inspect', 'gameswarm_wiki', 'gameswarm_knowledge'],
  );
});

test('Living Project Wiki auto-builds, pins locked rules, live-tunes config params, and grounds Harness prompts', () => {
  const ws = createWorkspace({ name: 'tmp-wiki-test', templateId: 'three3d' });
  try {
    const wiki = loadOrBuildWiki(ws.dir);
    assert.equal(wiki.pages.length, 6);
    assert.ok(wiki.entities.length >= 2);
    assert.ok(wiki.tuning.some((p) => p.key === 'speed'));

    const afterRule = addWikiLockedRule(ws.dir, '保持温暖童话画风');
    assert.ok(afterRule.lockedRules.includes('保持温暖童话画风'));

    const tuned = updateTuningParam(ws.dir, 'speed', 9.2);
    assert.equal(tuned.ok, true);
    assert.match(readWorkspaceFile(ws.dir, 'src/config.js'), /speed:\s*9\.2/);

    const promptCtx = buildWikiPromptContext(ws.dir);
    assert.match(promptCtx, /保持温暖童话画风/);
    assert.match(promptCtx, /speed=9\.2/);
  } finally {
    cleanupDir(ws.dir);
  }
});

test('12 Knowledge Packs auto-route per worker and Connectors probe & install real Unity/Blender/Godot/Tripo3D bridges', async () => {
  const ws = createWorkspace({ name: 'tmp-hub-test', templateId: 'three3d' });
  try {
    const packs = listKnowledgePacks(ws.dir);
    assert.equal(packs.length, 12);

    const routed = routeKnowledgeForWorker({ wsDir: ws.dir, worker: 'world-art', goal: '升级极光夜空光影与灯笼辉光', engine: 'three-3d' });
    assert.ok(routed.packs.some((p) => p.id === 'visual-lighting-pbr'));
    assert.match(routed.promptBlock, /ACESFilmicToneMapping/);

    const withCustom = addCustomKnowledgePack(ws.dir, { name: '独立测试铁律', rules: ['所有光源半径不超过15米'] });
    assert.equal(withCustom.length, 13);

    const conns = await probeConnectors(ws.dir);
    assert.equal(conns.length, 6);
    assert.deepEqual(conns.map((c) => c.id), ['blender', 'unity', 'godot', 'tripo3d', 'unreal', 'mcp']);

    for (const cid of ['blender', 'unity', 'godot', 'tripo3d', 'unreal']) {
      const inst = installConnectorBridge(ws.dir, cid);
      assert.equal(inst.ok, true);
      assert.ok(inst.created.length >= 1);
      for (const rel of inst.created) {
        assert.ok(fs.existsSync(path.join(ws.dir, rel)));
      }
    }
  } finally {
    cleanupDir(ws.dir);
  }
});

test('generateProjectFromIdea infers engine and builds a fresh multi-file project + Living Wiki from scratch', async () => {
  assert.equal(inferTemplateFromIdea('做一个 Godot 4 第三人称动作原型'), 'godot4');
  assert.equal(inferTemplateFromIdea('做一个 2D 像素横版跳跃肉鸽'), 'pixel2d');
  assert.equal(inferTemplateFromIdea('做一个 3D 浮空群岛滑翔探索'), 'three3d');

  const out = await generateProjectFromIdea({
    idea: '做一个赛博霓虹 3D 竞技场原型',
    name: 'tmp-gen-test',
    llm: { offline: true },
  });
  try {
    assert.equal(out.ok, true);
    assert.equal(out.workspace.engine, 'three-3d');
    assert.equal(out.wiki.pages.length, 6);
    assert.ok(out.swarm.workers.length === 3);
  } finally {
    cleanupDir(out.workspace.dir);
  }
});
