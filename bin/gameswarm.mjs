#!/usr/bin/env node
// GameSwarm CLI (bin/gameswarm.mjs)
// Run parallel multi-file game engineering swarms directly from any terminal or CI:
//   node bin/gameswarm.mjs --dir ./my-game "把3D场景改成熔岩地牢，增强冲刺粒子与音效"
import path from 'node:path';
import { createWorkspace, ensureDefaultWorkspace, inspectWorkspace } from '../src/workspace.js';
import { runMultiFileSwarm } from '../src/swarm.js';

const args = process.argv.slice(2);
let dir = '';
let template = '';
let asJson = false;
const rest = [];

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--dir' && args[i + 1]) dir = path.resolve(args[++i]);
  else if (args[i] === '--new' && args[i + 1]) template = args[++i];
  else if (args[i] === '--json') asJson = true;
  else rest.push(args[i]);
}

const goal = rest.join(' ').trim();
const ws = template ? createWorkspace({ templateId: template }) : dir ? inspectWorkspace(dir) : ensureDefaultWorkspace();

if (!goal) {
  console.log(`GameSwarm CLI | Workspace: ${ws.dir} (${ws.fileCount} files, engine: ${ws.engine})`);
  console.log('Usage: node bin/gameswarm.mjs [--dir <path>] [--new three3d|pixel2d|godot4] [--json] "<engineering goal>"');
  process.exit(0);
}

const res = await runMultiFileSwarm({
  wsDir: ws.dir,
  goal,
  onEvent: asJson ? null : (ev) => {
    if (ev.type === 'worker') console.log(`[${ev.state.toUpperCase()}] @${ev.worker} (${ev.file}) -> ${ev.detail}`);
  },
});

if (asJson) {
  console.log(JSON.stringify(res, null, 2));
} else {
  console.log(`\nDone in ${(res.totalMs / 1000).toFixed(2)}s (Parallel ${res.parallel.speedup}x speedup) | Modified: ${res.modifiedFiles.join(', ') || 'none'}`);
}
