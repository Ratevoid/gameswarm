// Real Multi-File Workspace Manager for GameSwarm (src/workspace.js)
// Opens ANY local game directory on disk OR scaffolds clean modular Three.js / 2D Pixel / Godot 4 projects.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT_TEMPLATES } from './templates.js';
import { buildZipBuffer } from './zip.js';

export const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const WORKSPACES_DIR = path.join(APP_ROOT, 'workspaces');

const TEXT_EXTS = new Set(['.js', '.mjs', '.ts', '.html', '.css', '.json', '.md', '.gd', '.tscn', '.godot', '.cfg', '.txt', '.glsl', '.wgsl']);

function ensureDir(d) {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
}

export function safeResolve(wsDir, relPath) {
  const root = path.resolve(wsDir);
  const full = path.resolve(root, String(relPath || '').replace(/^\/+/, ''));
  if (!full.startsWith(root)) throw new Error(`Path escapes workspace: ${relPath}`);
  return full;
}

export function detectProjectEngine(wsDir) {
  if (fs.existsSync(path.join(wsDir, 'project.godot'))) return 'godot-4';
  const htmlPath = path.join(wsDir, 'index.html');
  if (fs.existsSync(htmlPath)) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    if (/three/i.test(html)) return 'three-3d';
    return 'web-2d';
  }
  return 'generic';
}

export function listWorkspaceFiles(wsDir) {
  const root = path.resolve(wsDir);
  if (!fs.existsSync(root)) return [];
  const out = [];
  const walk = (dir, depth = 0) => {
    if (depth > 5) return;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules' || ent.name === 'dist' || ent.name === '.godot') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, depth + 1);
      else {
        const rel = path.relative(root, full).replace(/\\/g, '/');
        const st = fs.statSync(full);
        const ext = path.extname(ent.name).toLowerCase();
        out.push({ path: rel, size: st.size, ext, editable: TEXT_EXTS.has(ext) });
      }
    }
  };
  walk(root);
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

export function readWorkspaceFile(wsDir, relPath) {
  const full = safeResolve(wsDir, relPath);
  if (!fs.existsSync(full)) throw new Error(`File not found: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

export function writeWorkspaceFile(wsDir, relPath, content) {
  const full = safeResolve(wsDir, relPath);
  ensureDir(path.dirname(full));
  fs.writeFileSync(full, String(content), 'utf8');
  return { path: relPath, bytes: Buffer.byteLength(String(content), 'utf8') };
}

export function createWorkspace({ name, templateId = 'three3d' } = {}) {
  ensureDir(WORKSPACES_DIR);
  const tpl = PROJECT_TEMPLATES[templateId] || PROJECT_TEMPLATES.three3d;
  const cleanName = String(name || '').trim() || `game-${tpl.id}-${Date.now().toString(36).slice(-4)}`;
  const slug = cleanName.replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '') || `proj-${Date.now()}`;
  const wsDir = path.join(WORKSPACES_DIR, slug);
  ensureDir(wsDir);
  const files = tpl.files(cleanName);
  for (const [rel, content] of Object.entries(files)) {
    writeWorkspaceFile(wsDir, rel, content);
  }
  return inspectWorkspace(wsDir);
}

export function listSavedWorkspaces() {
  ensureDir(WORKSPACES_DIR);
  const list = [];
  for (const ent of fs.readdirSync(WORKSPACES_DIR, { withFileTypes: true })) {
    if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
    const dir = path.join(WORKSPACES_DIR, ent.name);
    list.push({
      id: ent.name,
      name: ent.name,
      dir,
      engine: detectProjectEngine(dir),
      hasIndex: fs.existsSync(path.join(dir, 'index.html')),
    });
  }
  return list;
}

function extractPalette(wsDir) {
  const candidates = ['src/config.js', 'scripts/world.gd'];
  for (const rel of candidates) {
    const full = path.join(wsDir, rel);
    if (!fs.existsSync(full)) continue;
    try {
      const txt = fs.readFileSync(full, 'utf8');
      const found = [];
      const seen = new Set();
      const re = /(\w+)\s*[:=]\s*['"`](#[0-9a-fA-F]{6})['"`]/g;
      let m;
      while ((m = re.exec(txt)) !== null && found.length < 8) {
        const hex = m[2].toLowerCase();
        if (!seen.has(hex)) {
          seen.add(hex);
          found.push({ label: m[1], hex });
        }
      }
      if (found.length) return found;
    } catch { /* ignore */ }
  }
  return [
    { label: 'skyTop', hex: '#2e295b' },
    { label: 'skyHorizon', hex: '#f59e6c' },
    { label: 'grass', hex: '#4f8a4b' },
    { label: 'lantern', hex: '#ffbe4f' },
    { label: 'water', hex: '#2a7b9b' },
  ];
}

export function inspectWorkspace(wsDir) {
  const resolved = path.resolve(wsDir);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Directory does not exist: ${wsDir}`);
  }
  const files = listWorkspaceFiles(resolved);
  const engine = detectProjectEngine(resolved);
  const hasIndex = fs.existsSync(path.join(resolved, 'index.html'));
  let designBible = '';
  const biblePath = path.join(resolved, 'DESIGN_BIBLE.md');
  if (fs.existsSync(biblePath)) {
    try { designBible = fs.readFileSync(biblePath, 'utf8'); } catch { /* ignore */ }
  }
  return {
    name: path.basename(resolved),
    dir: resolved,
    engine,
    hasIndex,
    fileCount: files.length,
    files,
    designBible,
    palette: extractPalette(resolved),
  };
}

export function ensureDefaultWorkspace() {
  ensureDir(WORKSPACES_DIR);
  const saved = listSavedWorkspaces();
  if (saved.length > 0) return inspectWorkspace(saved[0].dir);
  const defDir = path.join(WORKSPACES_DIR, 'untitled-3d');
  createWorkspace({ name: 'untitled-3d', templateId: 'three3d' });
  return inspectWorkspace(defDir);
}

export function exportWorkspaceZip(wsDir) {
  const root = path.resolve(wsDir);
  const files = listWorkspaceFiles(root);
  const map = {};
  for (const f of files) {
    if (f.size > 4 * 1024 * 1024) continue;
    map[f.path] = fs.readFileSync(path.join(root, f.path));
  }
  return buildZipBuffer(map);
}
