// Living Project Wiki Engine for GameSwarm Harness (src/wiki.js)
// Auto-builds & auto-evolves a structured 6-page interlinked Project Wiki (.gameswarm/wiki.json + wiki/*.md)
// for ANY local game directory (Three.js 3D, 2D Pixel, Godot 4, or arbitrary external repo).
// Solves AI game-dev context amnesia by grounding every parallel Harness run in locked rules & decision history.
import fs from 'node:fs';
import path from 'node:path';
import { detectProjectEngine, listWorkspaceFiles, readWorkspaceFile, writeWorkspaceFile } from './workspace.js';

function wikiDir(wsDir) {
  return path.join(path.resolve(wsDir), '.gameswarm');
}

function wikiJsonPath(wsDir) {
  return path.join(wikiDir(wsDir), 'wiki.json');
}

function extractExports(code) {
  const out = [];
  const re = /^\s*export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm;
  let m;
  while ((m = re.exec(String(code || ''))) !== null) out.push(m[1]);
  return out;
}

function extractPaletteFromFiles(wsDir) {
  for (const rel of ['src/config.js', 'scripts/world.gd']) {
    try {
      const txt = readWorkspaceFile(wsDir, rel);
      const found = [];
      const seen = new Set();
      const re = /(\w+)\s*[:=]\s*['"`](#[0-9a-fA-F]{6})['"`]/g;
      let m;
      while ((m = re.exec(txt)) !== null && found.length < 10) {
        const hex = m[2].toLowerCase();
        if (!seen.has(hex)) { seen.add(hex); found.push({ label: m[1], hex }); }
      }
      if (found.length) return found;
    } catch { /* ignore */ }
  }
  return [];
}

const TUNING_META = {
  speed: { label: '角色移速', min: 2, max: 16, step: 0.2, unit: 'm/s' },
  dashSpeed: { label: '冲刺速度', min: 6, max: 28, step: 0.5, unit: 'm/s' },
  dashCooldown: { label: '冲刺冷却', min: 0.2, max: 3.0, step: 0.05, unit: 's' },
  interactRadius: { label: '点灯交互半径', min: 1.5, max: 6.0, step: 0.1, unit: 'm' },
  fireflyRefill: { label: '萤火虫补油量', min: 4, max: 40, step: 1, unit: '%' },
  oilDrainPerSec: { label: '灯油消耗速度', min: 0.1, max: 2.5, step: 0.05, unit: '/s' },
  fireflyCount: { label: '萤火虫数量', min: 8, max: 80, step: 2, unit: '只' },
  lanternCount: { label: '村落灯笼数', min: 3, max: 12, step: 1, unit: '盏' },
  jumpVel: { label: '跳跃初速', min: 240, max: 720, step: 10, unit: 'px/s' },
  gravity: { label: '重力加速度', min: 400, max: 1800, step: 20, unit: 'px/s²' },
};

export function extractTuningParams(wsDir) {
  const params = [];
  for (const rel of ['src/config.js', 'scripts/player.gd']) {
    try {
      const txt = readWorkspaceFile(wsDir, rel);
      for (const [key, meta] of Object.entries(TUNING_META)) {
        const re = rel.endsWith('.gd')
          ? new RegExp(`var\\s+${key}\\s*[:=]+\\s*([0-9]+(?:\\.[0-9]+)?)`)
          : new RegExp(`\\b${key}\\s*:\\s*([0-9]+(?:\\.[0-9]+)?)`);
        const m = re.exec(txt);
        if (m) {
          params.push({
            key,
            label: meta.label,
            value: Number(m[1]),
            min: meta.min,
            max: meta.max,
            step: meta.step,
            unit: meta.unit,
            file: rel,
          });
        }
      }
      if (params.length) break;
    } catch { /* ignore */ }
  }
  return params;
}

function scanArchitecture(wsDir) {
  const files = listWorkspaceFiles(wsDir).filter((f) => /\.(js|mjs|gd|ts|html|tscn)$/i.test(f.path));
  const nodes = files.map((f) => {
    let exports = [];
    let owner = 'core';
    if (/world\.(js|gd)$/i.test(f.path)) owner = 'world-art';
    else if (/player\.(js|gd)$/i.test(f.path)) owner = 'gameplay';
    else if (/(config|audio|hud)\.(js|gd)$/i.test(f.path)) owner = 'audio-config';
    try {
      const code = readWorkspaceFile(wsDir, f.path);
      exports = extractExports(code);
    } catch { /* ignore */ }
    return { path: f.path, owner, size: f.size, exports };
  });

  const edges = [];
  for (const n of nodes) {
    try {
      const code = readWorkspaceFile(wsDir, n.path);
      const re = /from\s+['"]\.\/([^'"]+)['"]/g;
      let m;
      while ((m = re.exec(code)) !== null) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(n.path), m[1]));
        if (nodes.some((x) => x.path === target)) edges.push({ from: n.path, to: target });
      }
    } catch { /* ignore */ }
  }
  return { nodes, edges };
}

function scanEntities(wsDir, engine) {
  // Dynamically scan real entities from DESIGN_BIBLE.md bullet headings or source modules (zero hardcoded demo lore!)
  const dynamic = [];
  try {
    const bible = readWorkspaceFile(wsDir, 'DESIGN_BIBLE.md');
    const re = /^-\s+\*\*([^*]{2,24})\*\*[：:]\s*(.+)$/gm;
    let m;
    while ((m = re.exec(bible)) !== null && dynamic.length < 6) {
      const name = m[1].trim();
      if (/^(引擎|无冲突|当前阶段)/.test(name)) continue;
      dynamic.push({
        name,
        tag: '策划核心要素',
        module: engine === 'godot-4' ? 'scripts/player.gd' : 'src/player.js',
        summary: m[2].trim().slice(0, 90),
        links: ['[[architecture]]', '[[tuning]]'],
      });
    }
  } catch { /* optional */ }
  if (dynamic.length >= 2) return dynamic;

  if (engine === 'godot-4') {
    return [
      { name: '主角控制器 (CharacterBody3D)', tag: '可控角色', module: 'scripts/player.gd', summary: '基于 Godot 4 CharacterBody3D 实现平滑移动、重力与冲刺加速。', links: ['[[architecture]]'] },
      { name: '3D 场景与环境光 (Node3D)', tag: '世界环境', module: 'scripts/world.gd', summary: '管理 WorldEnvironment、方向光与程序化场景道具。', links: ['[[architecture]]'] },
      { name: '抬头 HUD 面板 (CanvasLayer)', tag: '界面反馈', module: 'scripts/hud.gd', summary: '实时展示游戏状态、连击与交互提示。', links: ['[[tuning]]'] },
    ];
  }
  if (engine === 'three-3d') {
    return [
      { name: '3D 主角控制器', tag: '核心实体', module: 'src/player.js', summary: '负责 WASD 移动、冲刺、交互判定、粒子爆发与平滑镜头跟随。', links: ['[[tuning]]', '[[architecture]]'] },
      { name: '世界场景与光照系统', tag: '场景环境', module: 'src/world.js', summary: '管理天空渐变、主辅光影、地形与可交互世界目标。', links: ['[[overview]]', '[[architecture]]'] },
      { name: '配置与程序化音效', tag: '数值与音频', module: 'src/config.js', summary: '集中定义主题色板、核心手感参数与 Web Audio 合成声效。', links: ['[[tuning]]'] },
    ];
  }
  return [
    { name: '2D 角色与物理系统', tag: '可控角色', module: 'src/player.js', summary: '负责 2D 平面移动、跳跃、碰撞检测与交互反馈。', links: ['[[tuning]]'] },
    { name: '关卡地形与背景渲染', tag: '关卡场景', module: 'src/world.js', summary: '绘制背景氛围、平台结构与收集目标。', links: ['[[architecture]]'] },
    { name: '色板数值与音频配置', tag: '数值与音频', module: 'src/config.js', summary: '集中维护色彩主题与核心物理手感参数。', links: ['[[tuning]]'] },
  ];
}

function buildRoadmap(engine) {
  if (engine === 'godot-4') {
    return [
      { title: '升级光影材质与环境粒子', tag: 'Godot 4 美术', prompt: '升级 Godot 4 场景环境光、天空盒材质与动态粒子氛围，同步更新 HUD 视觉风格' },
      { title: '打磨角色冲刺与跳跃手感', tag: '核心手感', prompt: '优化 player.gd 移动加速度、跳跃缓冲与冲刺冷却，增加状态提示反馈' },
    ];
  }
  if (engine === 'web-2d') {
    return [
      { title: '升级多层视差背景与光效', tag: '2D 美术', prompt: '为 2D 关卡加入多层视差背景、动态环境粒子与更鲜明的主角色剪影' },
      { title: '加入冲刺残影与爽快音效', tag: '手感反馈', prompt: '强化角色跳跃与冲刺残影特效，增加收集爆发粒子与清脆 Web Audio 音效' },
    ];
  }
  return [
    { title: '强化 3D 光影氛围与环境粒子', tag: '3D 美术', prompt: '升级天空渐层、柔和辉光粒子、地标建筑与水面/地面材质质感' },
    { title: '升级动作手感与交互反馈', tag: '核心玩法', prompt: '增强冲刺轨迹粒子、镜头微震反馈、多目标连击机制与和谐五声音阶音效' },
    { title: '扩展敌人/机关与关卡挑战', tag: '玩法深度', prompt: '加入会巡逻互动的新机关或敌人实体，形成完整的风险-回报玩法循环' },
  ];
}

function persistMarkdownMirrors(wsDir, wiki) {
  const mdDir = path.join(wikiDir(wsDir), 'wiki');
  fs.mkdirSync(mdDir, { recursive: true });
  fs.writeFileSync(wikiJsonPath(wsDir), JSON.stringify(wiki, null, 2), 'utf8');
  for (const p of wiki.pages) {
    fs.writeFileSync(path.join(mdDir, `${p.id}.md`), p.markdown, 'utf8');
  }
}

function buildOverviewMarkdown(wsName, engine, bible, lockedRules) {
  if (bible && bible.trim().length > 40) {
    return bible.trim() + (lockedRules.length
      ? `\n\n## 已锁定的创作约束（Harness 强制遵守）\n${lockedRules.map((r) => `- ${r}`).join('\n')}`
      : '');
  }
  return `# ${wsName} — 项目知识库总览\n\n- **检测引擎**：\`${engine}\`\n- **核心目标**：通过 GameSwarm 3 工种并行 Harness 持续演进玩法、画面与音效，参见 [[entities]]、[[architecture]] 与 [[tuning]]。\n`;
}

function buildEntitiesMarkdown(entities) {
  return `# 角色与实体图鉴\n\n以下实体由 Harness 自动从真实工程模块扫描归纳，改造玩法时可直接按名称提及：\n\n` +
    entities.map((e) => `## ${e.name}（${e.tag}）\n- **归属模块**：\`${e.module}\`\n- **机制说明**：${e.summary}\n- **相关词条**：${e.links.join(' · ')}`).join('\n\n');
}

function buildArchitectureMarkdown(arch) {
  return `# 系统架构与模块契约\n\nGameSwarm 通过互不重叠的文件所有权实现真并发，并在每次落盘前强制校验全部 \`export\` 接口契约：\n\n` +
    arch.nodes.map((n) => `- \`${n.path}\`（负责工种：**@${n.owner}**）— 导出契约：${n.exports.length ? n.exports.map((x) => `\`${x}\``).join(', ') : '入口/资源文件'}`).join('\n');
}

function buildTuningMarkdown(params, palette) {
  const pLines = params.length
    ? params.map((p) => `- **${p.label}**（\`${p.key}\`）：\`${p.value}${p.unit}\`（来源 \`${p.file}\`）`).join('\n')
    : '- 当前工程暂未检测到标准数值表，可通过对话让 Harness 自动建立集中式配置。';
  const cLines = palette.length
    ? palette.map((c) => `- **${c.label}**：\`${c.hex}\``).join('\n')
    : '- 暂未提取到主题色板。';
  return `# 数值与美术词典\n\n你可以直接拖动下方实时滑块调整手感数值（无需消耗模型 Token，立即热重载游戏）：\n\n## 核心手感参数\n${pLines}\n\n## 世界调色板\n${cLines}`;
}

function buildChangelogMarkdown(changelog) {
  if (!changelog.length) {
    return `# 演进日志与决策史\n\n> 尚无 AI 改造记录。你在左侧下达的每一次改动，Harness 都会自动提炼决策与并发耗时记录在此，防止长对话遗忘早期设定。`;
  }
  return `# 演进日志与决策史\n\n` + changelog.map((c) =>
    `## ${c.version} · ${c.time}（${c.speedup}x 并行加速 · ${c.wallSec}s）\n- **创作意图**：${c.goal}\n- **接入模型**：\`${c.model}\`\n` +
    c.bullets.map((b) => `- **${b.role}**：${b.text}`).join('\n')
  ).join('\n\n');
}

export function loadOrBuildWiki(wsDir, { forceRebuild = false } = {}) {
  const root = path.resolve(wsDir);
  const wsName = path.basename(root);
  const engine = detectProjectEngine(root);
  let existing = null;
  if (!forceRebuild && fs.existsSync(wikiJsonPath(root))) {
    try { existing = JSON.parse(fs.readFileSync(wikiJsonPath(root), 'utf8')); } catch { existing = null; }
  }

  let bible = '';
  try { bible = readWorkspaceFile(root, 'DESIGN_BIBLE.md'); } catch { /* optional */ }

  const lockedRules = existing?.lockedRules || [
    engine === 'three-3d'
      ? '保持风格化低多边形治愈美术与温暖光影层次，确保 60 FPS 流畅可玩'
      : '保持模块边界清晰、零外部失效 CDN 依赖、交互即时响应',
    '严禁破坏跨文件 export 导出契约，所有改动必须通过语法门禁',
  ];
  const changelog = existing?.changelog || [];
  const versionNum = existing?.versionNum || 0;
  const version = `v1.${versionNum}`;

  const palette = extractPaletteFromFiles(root);
  const tuning = extractTuningParams(root);
  const architecture = scanArchitecture(root);
  const entities = scanEntities(root, engine);
  const roadmap = buildRoadmap(engine);

  const pages = [
    { id: 'overview', title: '世界观与核心循环', badge: version, markdown: existing?.customPages?.overview || buildOverviewMarkdown(wsName, engine, bible, lockedRules) },
    { id: 'entities', title: '角色与实体图鉴', badge: `${entities.length}`, markdown: buildEntitiesMarkdown(entities) },
    { id: 'architecture', title: '系统架构与契约', badge: `${architecture.nodes.length}`, markdown: buildArchitectureMarkdown(architecture) },
    { id: 'tuning', title: '数值与美术词典', badge: `${tuning.length}`, markdown: buildTuningMarkdown(tuning, palette) },
    { id: 'changelog', title: '演进日志与决策史', badge: `${changelog.length}`, markdown: buildChangelogMarkdown(changelog) },
    { id: 'roadmap', title: '创作路线与灵感', badge: `${roadmap.length}`, markdown: '# 创作路线与一键灵感\n\n点击下方任意灵感卡片，直接交由 3 工种并行 Harness 实现。' },
  ];

  const wiki = {
    project: wsName,
    engine,
    version,
    versionNum,
    updatedAt: new Date().toISOString(),
    lockedRules,
    palette,
    tuning,
    architecture,
    entities,
    changelog,
    roadmap,
    customPages: existing?.customPages || {},
    pages,
  };

  persistMarkdownMirrors(root, wiki);
  return wiki;
}

export function evolveWikiAfterRun(wsDir, runResult) {
  const wiki = loadOrBuildWiki(wsDir);
  const nextNum = (wiki.versionNum || 0) + 1;
  const now = new Date();
  const tStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  wiki.versionNum = nextNum;
  wiki.version = `v1.${nextNum}`;
  wiki.changelog.unshift({
    version: wiki.version,
    time: tStr,
    runId: runResult.runId,
    goal: runResult.goal,
    model: runResult.model,
    speedup: runResult.parallel?.speedup || 1,
    wallSec: ((runResult.parallel?.wallMs || 0) / 1000).toFixed(1),
    modifiedFiles: runResult.modifiedFiles || [],
    bullets: runResult.creatorSummary || [],
  });
  if (wiki.changelog.length > 20) wiki.changelog.pop();

  // Re-scan live codebase so Wiki ALWAYS reflects ground truth!
  wiki.palette = extractPaletteFromFiles(wsDir);
  wiki.tuning = extractTuningParams(wsDir);
  wiki.architecture = scanArchitecture(wsDir);
  wiki.updatedAt = now.toISOString();

  let bible = '';
  try { bible = readWorkspaceFile(wsDir, 'DESIGN_BIBLE.md'); } catch { /* ignore */ }
  wiki.pages = [
    { id: 'overview', title: '世界观与核心循环', badge: wiki.version, markdown: wiki.customPages?.overview || buildOverviewMarkdown(wiki.project, wiki.engine, bible, wiki.lockedRules) },
    { id: 'entities', title: '角色与实体图鉴', badge: `${wiki.entities.length}`, markdown: buildEntitiesMarkdown(wiki.entities) },
    { id: 'architecture', title: '系统架构与契约', badge: `${wiki.architecture.nodes.length}`, markdown: buildArchitectureMarkdown(wiki.architecture) },
    { id: 'tuning', title: '数值与美术词典', badge: `${wiki.tuning.length}`, markdown: buildTuningMarkdown(wiki.tuning, wiki.palette) },
    { id: 'changelog', title: '演进日志与决策史', badge: `${wiki.changelog.length}`, markdown: buildChangelogMarkdown(wiki.changelog) },
    { id: 'roadmap', title: '创作路线与灵感', badge: `${wiki.roadmap.length}`, markdown: '# 创作路线与一键灵感\n\n点击下方任意灵感卡片，直接交由 3 工种并行 Harness 实现。' },
  ];

  persistMarkdownMirrors(wsDir, wiki);
  return {
    version: wiki.version,
    pagesUpdated: ['architecture', 'tuning', 'changelog'],
    summary: `项目 Wiki 已自动演进至 ${wiki.version}（同步最新色板、数值与决策史）`,
  };
}

export function addWikiLockedRule(wsDir, ruleText) {
  const clean = String(ruleText || '').trim();
  if (!clean) throw new Error('规则内容不能为空');
  const wiki = loadOrBuildWiki(wsDir);
  if (!wiki.lockedRules.includes(clean)) wiki.lockedRules.push(clean);
  persistMarkdownMirrors(wsDir, wiki);
  return loadOrBuildWiki(wsDir);
}

export function removeWikiLockedRule(wsDir, index) {
  const wiki = loadOrBuildWiki(wsDir);
  if (index >= 0 && index < wiki.lockedRules.length) wiki.lockedRules.splice(index, 1);
  persistMarkdownMirrors(wsDir, wiki);
  return loadOrBuildWiki(wsDir);
}

export function updateTuningParam(wsDir, key, value) {
  const num = Number(value);
  if (!Number.isFinite(num)) throw new Error('数值无效');
  const wiki = loadOrBuildWiki(wsDir);
  const hit = wiki.tuning.find((p) => p.key === key);
  if (!hit) throw new Error(`未找到可调参数：${key}`);
  const before = readWorkspaceFile(wsDir, hit.file);
  const re = hit.file.endsWith('.gd')
    ? new RegExp(`(var\\s+${key}\\s*[:=]+\\s*)([0-9]+(?:\\.[0-9]+)?)`)
    : new RegExp(`(\\b${key}\\s*:\\s*)([0-9]+(?:\\.[0-9]+)?)`);
  if (!re.test(before)) throw new Error(`源文件中未匹配到 ${key}`);
  const after = before.replace(re, `$1${num}`);
  writeWorkspaceFile(wsDir, hit.file, after);
  return { ok: true, key, value: num, file: hit.file, wiki: loadOrBuildWiki(wsDir) };
}

export function buildWikiPromptContext(wsDir) {
  const wiki = loadOrBuildWiki(wsDir);
  const rules = wiki.lockedRules.map((r) => `- ${r}`).join('\n');
  const recent = wiki.changelog.slice(0, 3)
    .map((c) => `- [${c.version}] 需求「${c.goal}」→ ${c.bullets.map((b) => b.text).join('；')}`)
    .join('\n');
  const tuning = wiki.tuning.map((p) => `${p.key}=${p.value}`).join(', ');
  return [
    `【项目 Living Wiki (${wiki.version}) · 防失忆记忆锚点】`,
    rules ? `已锁定创作约束（必须遵守）：\n${rules}` : '',
    tuning ? `当前核心数值：${tuning}` : '',
    recent ? `最近决策演进历史（切勿破坏或覆盖既有亮点）：\n${recent}` : '',
  ].filter(Boolean).join('\n');
}
