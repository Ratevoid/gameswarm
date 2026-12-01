#!/usr/bin/env node
// GameSwarm Standard JSON-RPC 2.0 Stdio MCP Server (bin/gameswarm_mcp.mjs)
// Plugs directly into Claude Code, Codex, Cursor, Qoder, or Antigravity!
import readline from 'node:readline';
import { createWorkspace, ensureDefaultWorkspace, inspectWorkspace } from '../src/workspace.js';
import { rollbackSwarmRun, runMultiFileSwarm } from '../src/swarm.js';
import { loadOrBuildWiki } from '../src/wiki.js';
import { listKnowledgePacks } from '../src/knowledge.js';
import { probeConnectors } from '../src/connectors.js';

const TOOLS = [
  {
    name: 'gameswarm_create_project',
    description: 'Scaffold a clean modular multi-file game project on disk (three3d / pixel2d / godot4) with DESIGN_BIBLE.md and parallel file ownership.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' }, templateId: { type: 'string', enum: ['three3d', 'pixel2d', 'godot4'] } } },
  },
  {
    name: 'gameswarm_parallel_edit',
    description: 'Dispatch 3 non-overlapping specialist workers (@world-art, @gameplay, @audio-config) in parallel on any local game project directory, with syntax gates and atomic rollback.',
    inputSchema: { type: 'object', properties: { dir: { type: 'string' }, goal: { type: 'string' } }, required: ['goal'] },
  },
  {
    name: 'gameswarm_rollback',
    description: 'Atomically roll back all files modified by a previous GameSwarm runId.',
    inputSchema: { type: 'object', properties: { runId: { type: 'string' } }, required: ['runId'] },
  },
  {
    name: 'gameswarm_inspect',
    description: 'Inspect any local game repository directory (engine detection, file tree, editable modules).',
    inputSchema: { type: 'object', properties: { dir: { type: 'string' } } },
  },
  {
    name: 'gameswarm_wiki',
    description: 'Read or rebuild the Living Project Wiki (overview, entities, architecture contracts, tuning codex, decision changelog) for any local game workspace.',
    inputSchema: { type: 'object', properties: { dir: { type: 'string' }, rebuild: { type: 'boolean' } } },
  },
  {
    name: 'gameswarm_knowledge',
    description: 'Inspect built-in battle-tested game engineering Knowledge Packs (12 packs: PBR lighting, game feel, physics audit, toon shader, audio mix, Godot 4, Unity URP, Tripo3D/Blender) and live local Engine/DCC Connectors.',
    inputSchema: { type: 'object', properties: { dir: { type: 'string' } } },
  },
];

const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\n');
const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on('line', async (line) => {
  const s = line.trim();
  if (!s) return;
  let req;
  try { req = JSON.parse(s); } catch { return; }
  const { id, method, params } = req;
  try {
    if (method === 'initialize') {
      send({ jsonrpc: '2.0', id, result: { protocolVersion: '2024-11-05', capabilities: { tools: {} }, serverInfo: { name: 'gameswarm-mcp', version: '1.0.0' } } });
      return;
    }
    if (method === 'notifications/initialized') return;
    if (method === 'tools/list') { send({ jsonrpc: '2.0', id, result: { tools: TOOLS } }); return; }
    if (method === 'tools/call') {
      const name = params?.name;
      const args = params?.arguments || {};
      let out;
      if (name === 'gameswarm_create_project') out = createWorkspace(args);
      else if (name === 'gameswarm_inspect') out = args.dir ? inspectWorkspace(args.dir) : ensureDefaultWorkspace();
      else if (name === 'gameswarm_wiki') {
        const ws = args.dir ? inspectWorkspace(args.dir) : ensureDefaultWorkspace();
        out = loadOrBuildWiki(ws.dir, { forceRebuild: Boolean(args.rebuild) });
      }
      else if (name === 'gameswarm_knowledge') {
        const ws = args.dir ? inspectWorkspace(args.dir) : ensureDefaultWorkspace();
        out = { knowledge: listKnowledgePacks(ws.dir), connectors: await probeConnectors(ws.dir) };
      }
      else if (name === 'gameswarm_rollback') out = rollbackSwarmRun(args.runId);
      else if (name === 'gameswarm_parallel_edit') {
        const ws = args.dir ? inspectWorkspace(args.dir) : ensureDefaultWorkspace();
        out = await runMultiFileSwarm({ wsDir: ws.dir, goal: args.goal });
      } else throw new Error(`Unknown tool: ${name}`);
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
      return;
    }
    if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } });
  } catch (e) {
    if (id !== undefined) send({ jsonrpc: '2.0', id, error: { code: -32000, message: String(e.message || e) } });
  }
});
