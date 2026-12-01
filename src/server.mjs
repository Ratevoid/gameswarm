#!/usr/bin/env node
// GameSwarm Standalone HTTP Server & Model-Agnostic Game Engineering Harness Host (src/server.mjs)
// Launches clean with ZERO forced pre-baked demo projects — opens directly into the Creation Launchpad!
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT, createWorkspace, exportWorkspaceZip, inspectWorkspace, listSavedWorkspaces, readWorkspaceFile, safeResolve, writeWorkspaceFile } from './workspace.js';
import { rollbackSwarmRun, runMultiFileSwarm } from './swarm.js';
import { generateProjectFromIdea } from './generator.js';
import { chatCompletion, resolveLlmConfig, setRuntimeLlmConfig } from './llm.js';
import { addWikiLockedRule, loadOrBuildWiki, removeWikiLockedRule, updateTuningParam } from './wiki.js';
import { addCustomKnowledgePack, listKnowledgePacks, toggleKnowledgePack } from './knowledge.js';
import { installConnectorBridge, probeConnectors } from './connectors.js';

const PORT = Number(process.argv[2] || process.env.PORT || 5200);
const HOST = process.env.HOST || (PORT === 7860 ? '0.0.0.0' : '127.0.0.1');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.gd': 'text/plain; charset=utf-8',
  '.tscn': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
};

let activeWs = null; // Clean Launchpad home on boot — zero forced pre-baked demos!

async function readJson(req) {
  let body = '';
  for await (const c of req) body += c;
  return JSON.parse(body || '{}');
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function serveStatic(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const p = decodeURIComponent(u.pathname);

    // ─── API Routes ──────────────────────────────────────────────────────────
    if (req.method === 'GET' && p === '/api/state') {
      if (activeWs && fs.existsSync(activeWs.dir)) activeWs = inspectWorkspace(activeWs.dir);
      else activeWs = null;
      const llm = resolveLlmConfig();
      const wiki = activeWs ? loadOrBuildWiki(activeWs.dir) : null;
      const knowledge = listKnowledgePacks(activeWs ? activeWs.dir : APP_ROOT);
      const connectors = await probeConnectors(activeWs ? activeWs.dir : null);
      sendJson(res, 200, {
        workspace: activeWs,
        savedWorkspaces: listSavedWorkspaces(),
        wiki,
        knowledge,
        connectors,
        llm: { ready: llm.ready, provider: llm.provider, model: llm.model, baseUrl: llm.baseUrl },
      });
      return;
    }

    if (req.method === 'POST' && p === '/api/project/generate') {
      const b = await readJson(req);
      if (b.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
        const sendEv = (obj) => { try { res.write(`data: ${JSON.stringify(obj)}\n\n`); } catch {} };
        try {
          const out = await generateProjectFromIdea({ idea: b.idea, name: b.name, engineHint: b.engineHint || 'auto', onEvent: sendEv });
          activeWs = out.workspace;
        } catch (err) {
          sendEv({ type: 'error', error: String(err.message || err) });
        }
        res.end();
        return;
      }
      const out = await generateProjectFromIdea({ idea: b.idea, name: b.name, engineHint: b.engineHint || 'auto' });
      activeWs = out.workspace;
      sendJson(res, 200, { ...out, savedWorkspaces: listSavedWorkspaces() });
      return;
    }

    if (req.method === 'POST' && p === '/api/workspace/create') {
      const b = await readJson(req);
      activeWs = createWorkspace({ name: b.name, templateId: b.templateId || 'three3d' });
      const wiki = loadOrBuildWiki(activeWs.dir);
      sendJson(res, 200, { ok: true, workspace: activeWs, wiki, savedWorkspaces: listSavedWorkspaces() });
      return;
    }

    if (req.method === 'POST' && p === '/api/workspace/open') {
      const b = await readJson(req);
      if (!b.dir) { sendJson(res, 400, { error: '请输入有效的本地项目路径' }); return; }
      activeWs = inspectWorkspace(b.dir);
      const wiki = loadOrBuildWiki(activeWs.dir);
      sendJson(res, 200, { ok: true, workspace: activeWs, wiki, savedWorkspaces: listSavedWorkspaces() });
      return;
    }

    if (req.method === 'POST' && p === '/api/workspace/close') {
      activeWs = null;
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === 'POST' && p === '/api/knowledge/toggle') {
      const b = await readJson(req);
      const knowledge = toggleKnowledgePack(activeWs ? activeWs.dir : APP_ROOT, b.id, Boolean(b.enabled));
      sendJson(res, 200, { ok: true, knowledge });
      return;
    }

    if (req.method === 'POST' && p === '/api/knowledge/add') {
      const b = await readJson(req);
      const knowledge = addCustomKnowledgePack(activeWs ? activeWs.dir : APP_ROOT, b);
      sendJson(res, 200, { ok: true, knowledge });
      return;
    }

    if (req.method === 'POST' && p === '/api/connectors/install') {
      if (!activeWs) { sendJson(res, 400, { error: '请先新建或打开一个游戏工程，再向该工程写入连接器桥接文件' }); return; }
      const b = await readJson(req);
      const out = installConnectorBridge(activeWs.dir, b.id);
      activeWs = inspectWorkspace(activeWs.dir);
      const connectors = await probeConnectors(activeWs.dir);
      sendJson(res, 200, { ...out, connectors, workspace: activeWs });
      return;
    }

    if (req.method === 'GET' && p === '/api/wiki') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const rebuild = u.searchParams.get('rebuild') === '1';
      const wiki = loadOrBuildWiki(activeWs.dir, { forceRebuild: rebuild });
      sendJson(res, 200, { ok: true, wiki });
      return;
    }

    if (req.method === 'POST' && p === '/api/wiki/rule') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const b = await readJson(req);
      const wiki = b.action === 'remove'
        ? removeWikiLockedRule(activeWs.dir, Number(b.index))
        : addWikiLockedRule(activeWs.dir, b.rule);
      sendJson(res, 200, { ok: true, wiki });
      return;
    }

    if (req.method === 'POST' && p === '/api/wiki/tuning') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const b = await readJson(req);
      const out = updateTuningParam(activeWs.dir, b.key, b.value);
      activeWs = inspectWorkspace(activeWs.dir);
      sendJson(res, 200, { ...out, workspace: activeWs });
      return;
    }

    if (req.method === 'POST' && p === '/api/settings/test') {
      const b = await readJson(req);
      const cfg = resolveLlmConfig({ baseUrl: b.baseUrl, model: b.model, apiKey: b.apiKey });
      if (!cfg.ready) { sendJson(res, 400, { ok: false, error: '请先填写有效的 Base URL 与 API Key' }); return; }
      const t0 = performance.now();
      const resp = await chatCompletion(cfg, { messages: [{ role: 'user', content: 'Reply OK' }], max_tokens: 8, temperature: 0 }, { timeoutMs: 12000 });
      sendJson(res, 200, { ok: true, ms: Math.round(performance.now() - t0), model: cfg.model, sample: resp.text.slice(0, 24) });
      return;
    }

    if (req.method === 'POST' && p === '/api/settings/llm') {
      const b = await readJson(req);
      setRuntimeLlmConfig(b);
      const llm = resolveLlmConfig();
      sendJson(res, 200, { ok: true, llm: { ready: llm.ready, provider: llm.provider, model: llm.model, baseUrl: llm.baseUrl } });
      return;
    }

    if (req.method === 'GET' && p === '/api/file') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const rel = u.searchParams.get('path') || '';
      const content = readWorkspaceFile(activeWs.dir, rel);
      sendJson(res, 200, { path: rel, content });
      return;
    }

    if (req.method === 'POST' && p === '/api/file') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const b = await readJson(req);
      const out = writeWorkspaceFile(activeWs.dir, b.path, b.content ?? '');
      activeWs = inspectWorkspace(activeWs.dir);
      sendJson(res, 200, { ok: true, ...out, workspace: activeWs });
      return;
    }

    if (req.method === 'POST' && p === '/api/swarm/run') {
      if (!activeWs) { sendJson(res, 400, { error: '请先创建或打开一个游戏工程' }); return; }
      const b = await readJson(req);
      if (b.stream) {
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
        const sendEv = (obj) => { try { res.write(`data: ${JSON.stringify(obj)}\n\n`); } catch {} };
        await runMultiFileSwarm({ wsDir: activeWs.dir, goal: b.goal, onEvent: sendEv });
        activeWs = inspectWorkspace(activeWs.dir);
        res.end();
        return;
      }
      const out = await runMultiFileSwarm({ wsDir: activeWs.dir, goal: b.goal });
      activeWs = inspectWorkspace(activeWs.dir);
      sendJson(res, 200, { ...out, workspace: activeWs });
      return;
    }

    if (req.method === 'POST' && p === '/api/swarm/rollback') {
      const b = await readJson(req);
      const out = rollbackSwarmRun(b.runId);
      if (activeWs) activeWs = inspectWorkspace(activeWs.dir);
      sendJson(res, out.ok ? 200 : 400, { ...out, workspace: activeWs });
      return;
    }

    if (req.method === 'GET' && p === '/api/workspace/export') {
      if (!activeWs) { sendJson(res, 400, { error: '当前未打开工程' }); return; }
      const zip = exportWorkspaceZip(activeWs.dir);
      const fname = encodeURIComponent(`${activeWs.name}.zip`);
      res.writeHead(200, {
        'content-type': 'application/zip',
        'content-disposition': `attachment; filename="gameswarm-project.zip"; filename*=UTF-8''${fname}`,
        'content-length': String(zip.length),
        'cache-control': 'no-store',
      });
      res.end(zip);
      return;
    }

    // ─── Live Multi-File Workspace Preview Host (/preview/*) ─────────────────
    if (p === '/preview' || p.startsWith('/preview/')) {
      if (!activeWs) { res.writeHead(404); res.end('No active workspace'); return; }
      const rel = p.replace(/^\/preview\/?/, '') || 'index.html';
      const target = safeResolve(activeWs.dir, rel);
      serveStatic(res, target);
      return;
    }

    // ─── Vendored Runtime (/vendor/*) ────────────────────────────────────────
    if (p.startsWith('/vendor/')) {
      const target = safeResolve(path.join(APP_ROOT, 'vendor'), p.slice('/vendor/'.length));
      serveStatic(res, target);
      return;
    }

    // ─── Workbench UI Static Files (web/*) ───────────────────────────────────
    const uiRel = p === '/' ? 'index.html' : p.replace(/^\/+/, '');
    const uiTarget = safeResolve(path.join(APP_ROOT, 'web'), uiRel);
    serveStatic(res, uiTarget);
  } catch (e) {
    if (!res.headersSent) sendJson(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  const llm = resolveLlmConfig();
  console.log(`GameSwarm Harness Studio -> http://${HOST}:${PORT}/  [mode: launchpad | llm: ${llm.provider}/${llm.model}]`);
});
