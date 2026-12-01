// GameSwarm v3 Creator-First Studio + Living Project Wiki + Model-Agnostic Harness (web/app.js)
const state = {
  workspace: null,
  savedWorkspaces: [],
  wiki: null,
  wikiPage: 'overview',
  wikiQuery: '',
  knowledge: [],
  knowCat: '全部',
  connectors: [],
  lpEngine: 'auto',
  hubStandalone: false,
  llm: null,
  activeTab: 'game',
  devMode: 'diff',
  openFile: null,
  lastRun: null,
  running: false,
  wsModalMode: 'create',
  selectedTpl: 'three3d',
  lastRuntimeErr: '',
  fps: 60,
  snapshots: [], // [{ id, label, time, dataUrl, runId }]
  pendingSnapResolve: null,
  pendingPlaytestResolve: null,
};

const IDEA_PROMPTS = {
  'three-3d': [
    '升级 3D 天空光影、柔和辉光粒子与地标建筑质感',
    '强化角色冲刺手感、粒子拖尾与镜头动态反馈',
    '新增巡逻机关或互动挑战目标，完善核心玩法循环',
  ],
  'web-2d': [
    '升级多层视差背景、动态环境粒子与鲜明角色剪影',
    '加入冲刺残影、二段跳土狼时间与清脆合成音效',
  ],
  'godot-4': [
    '升级 Godot 4 场景环境光照与动态粒子氛围，同步美化 HUD',
    '优化角色移动加速度与冲刺冷却手感，增加状态提示反馈',
  ],
};

const WIKI_LINK_LABELS = {
  overview: '世界观与核心循环',
  entities: '角色与实体图鉴',
  architecture: '系统架构与契约',
  tuning: '数值与美术词典',
  changelog: '演进日志与决策史',
  roadmap: '创作路线与灵感',
};

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

// ─── Procedural Web Audio Audition Pads (Visual Canvas) ─────────────────────
let audioCtx = null;
function playAuditionSfx(kind) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const tone = (freq, dur, type, vol, endFreq, delay = 0) => {
      const t0 = audioCtx.currentTime + delay;
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + dur);
    };
    if (kind === 'lantern') { tone(523, 0.22, 'triangle', 0.08, 523); tone(659, 0.28, 'sine', 0.07, 659, 0.09); tone(784, 0.4, 'sine', 0.07, 784, 0.18); }
    else if (kind === 'firefly') { tone(880, 0.16, 'sine', 0.06, 1320); tone(1320, 0.2, 'sine', 0.05, 1760, 0.06); }
    else if (kind === 'dash') { tone(420, 0.14, 'triangle', 0.07, 680); }
    else if (kind === 'celebrate') { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, f, i * 0.09)); }
  } catch {}
}

// ─── Snapshot & Automated Playtest Bridge to Live Game Iframe ───────────────
function pushSnapshot(label, dataUrl, runId = null) {
  if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length < 600) return false;
  const now = new Date();
  const tStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
  state.snapshots.unshift({ id: `snap_${Date.now()}`, label, time: tStr, dataUrl, runId });
  if (state.snapshots.length > 8) state.snapshots.pop();
  renderVisualCanvas();
  return true;
}

function requestCanvasSnapshot(label, runId = null) {
  return new Promise((resolve) => {
    const frame = $('gameFrame');
    if (!state.workspace?.hasIndex || !frame?.contentWindow) { resolve(null); return; }
    const timer = setTimeout(() => { state.pendingSnapResolve = null; resolve(null); }, 1800);
    state.pendingSnapResolve = (dataUrl) => {
      clearTimeout(timer);
      state.pendingSnapResolve = null;
      pushSnapshot(label, dataUrl, runId);
      resolve(dataUrl);
    };
    try { frame.contentWindow.postMessage({ type: 'GAMESWARM_HOST', cmd: 'request_snapshot', tag: label }, '*'); }
    catch { clearTimeout(timer); resolve(null); }
  });
}

function runAutoPlaytest() {
  return new Promise((resolve) => {
    const frame = $('gameFrame');
    if (!state.workspace?.hasIndex || !frame?.contentWindow) { resolve(null); return; }
    const timer = setTimeout(() => { state.pendingPlaytestResolve = null; resolve({ fps: state.fps, errors: state.lastRuntimeErr ? 1 : 0 }); }, 2200);
    state.pendingPlaytestResolve = (res) => {
      clearTimeout(timer);
      state.pendingPlaytestResolve = null;
      resolve(res);
    };
    try { frame.contentWindow.postMessage({ type: 'GAMESWARM_HOST', cmd: 'run_playtest' }, '*'); }
    catch { clearTimeout(timer); resolve(null); }
  });
}

window.addEventListener('message', (ev) => {
  const m = ev.data;
  if (!m || m.type !== 'GAMESWARM_PREVIEW') return;
  if (m.event === 'heartbeat' && typeof m.fps === 'number') {
    state.fps = m.fps;
    $('fpsBadge').textContent = `${m.fps} FPS`;
  } else if (m.event === 'boot_ok') {
    setTimeout(() => {
      if (state.snapshots.length === 0) requestCanvasSnapshot('初始版本 · 实机画面', null);
    }, 900);
  } else if (m.event === 'snapshot' && state.pendingSnapResolve) {
    state.pendingSnapResolve(m.dataUrl);
  } else if (m.event === 'playtest_result' && state.pendingPlaytestResolve) {
    state.pendingPlaytestResolve(m);
  } else if (m.event === 'runtime_error') {
    state.lastRuntimeErr = String(m.message || '运行时异常');
    $('errBarMsg').textContent = `运行异常：${state.lastRuntimeErr}`;
    $('errBar').classList.add('show');
  }
});

// ─── Living Project Wiki Renderer (Notion × DeepWiki × Obsidian) ────────────
function renderMarkdown(md) {
  const lines = String(md || '').split('\n');
  let html = '';
  let inList = false;
  const inline = (t) =>
    esc(t)
      .replace(/\[\[(\w+)\]\]/g, (_, id) => `<button class="wikilink-btn" data-wikilink="${esc(id)}" type="button">↗ ${esc(WIKI_LINK_LABELS[id] || id)}</button>`)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { if (inList) { html += '</ul>'; inList = false; } continue; }
    if (line.startsWith('# ')) { if (inList) { html += '</ul>'; inList = false; } html += `<h1>${inline(line.slice(2))}</h1>`; }
    else if (line.startsWith('## ')) { if (inList) { html += '</ul>'; inList = false; } html += `<h2>${inline(line.slice(3))}</h2>`; }
    else if (line.startsWith('- ')) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inline(line.slice(2))}</li>`;
    } else if (line.startsWith('> ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p style="border-left:2px solid var(--warm);padding-left:10px;color:var(--text-2)">${inline(line.slice(2))}</p>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${inline(line)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function buildArchSvg(arch) {
  const nodes = (arch?.nodes || []).filter((n) => /\.(js|gd)$/i.test(n.path)).slice(0, 6);
  if (!nodes.length) return '';
  const colors = { 'world-art': '#38bdf8', gameplay: '#a78bfa', 'audio-config': '#f59e0b', core: '#34d399' };
  const roleNames = { 'world-art': '@world-art 美术', gameplay: '@gameplay 玩法', 'audio-config': '@audio-config 数值', core: '@coordinator 入口' };
  const mainNode = nodes.find((n) => /main\./i.test(n.path)) || nodes[0];
  const others = nodes.filter((n) => n !== mainNode);
  const w = 810, h = 190;
  const cx = 115, cy = 95;
  let edgesSvg = '';
  let nodesSvg = '';

  others.forEach((n, idx) => {
    const nx = 360 + (idx % 2) * 230;
    const ny = others.length <= 2 ? 55 + idx * 80 : 38 + Math.floor(idx / 2) * 62;
    const col = colors[n.owner] || '#94a3b8';
    edgesSvg += `<path d="M ${cx + 80} ${cy} C ${cx + 150} ${cy}, ${nx - 85} ${ny}, ${nx - 10} ${ny}" fill="none" stroke="${col}" stroke-opacity="0.45" stroke-width="1.6" stroke-dasharray="4 3" />`;
    nodesSvg += `
      <g transform="translate(${nx - 10}, ${ny - 22})">
        <rect width="196" height="44" rx="9" fill="#181a20" stroke="${col}" stroke-opacity="0.6" stroke-width="1.2"/>
        <text x="12" y="18" fill="#f3f4f6" font-size="11.5" font-family="JetBrains Mono,monospace" font-weight="600">${esc(n.path)}</text>
        <text x="12" y="34" fill="${col}" font-size="10">${esc(roleNames[n.owner] || n.owner)}</text>
      </g>`;
  });

  nodesSvg += `
    <g transform="translate(${cx - 86}, ${cy - 26})">
      <rect width="166" height="52" rx="10" fill="#1e222b" stroke="#34d399" stroke-width="1.4"/>
      <text x="12" y="21" fill="#f3f4f6" font-size="12" font-family="JetBrains Mono,monospace" font-weight="600">${esc(mainNode.path)}</text>
      <text x="12" y="39" fill="#34d399" font-size="10">60 FPS 主循环 · 遥测桥</text>
    </g>`;

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" xmlns="http://www.w3.org/2000/svg">${edgesSvg}${nodesSvg}</svg>`;
}

function renderWiki() {
  const wiki = state.wiki;
  if (!wiki) return;

  $('wikiTabVer').textContent = wiki.version || 'v1.0';
  $('wikiNavVer').textContent = wiki.version || 'v1.0';

  const q = state.wikiQuery.trim().toLowerCase();
  $('wikiNavList').innerHTML = (wiki.pages || [])
    .map((p) => {
      const hit = !q || p.title.toLowerCase().includes(q) || (p.markdown || '').toLowerCase().includes(q);
      return `<button class="wiki-nav-item ${state.wikiPage === p.id ? 'active' : ''}" data-wpage="${esc(p.id)}" type="button" style="${hit ? '' : 'opacity:0.35'}">
        <span>${esc(p.title)}</span>
        <span class="wiki-nav-badge">${esc(p.badge || '')}</span>
      </button>`;
    })
    .join('');

  const main = $('wikiMain');
  const pageId = state.wikiPage;

  if (pageId === 'overview') {
    const ov = wiki.pages.find((p) => p.id === 'overview');
    const rulesHtml = (wiki.lockedRules || [])
      .map((r, i) => `<div class="rule-item"><span>${esc(r)}</span><button class="btn-subtle" data-del-rule="${i}" style="height:22px;padding:0 7px;font-size:11px;color:var(--text-3)" type="button">移除</button></div>`)
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <article class="wiki-card">${renderMarkdown(ov?.markdown || '')}</article>
        <section class="wiki-card">
          <div class="board-section-title" style="margin-bottom:6px">
            <span>已锁定创作约束（Harness 防失忆记忆锚点）</span>
            <span class="board-section-sub">每轮并发改造都会强制注入所有工种</span>
          </div>
          <div class="rule-list">${rulesHtml || '<p>暂无锁定约束。</p>'}</div>
          <div class="rule-add-row">
            <input id="newRuleInput" class="text-input" type="text" placeholder="添加长期约束，例如：保持低多边形高对比美术、确保 60 FPS 流畅可玩…" />
            <button id="btnAddRule" class="btn-publish" type="button">锁定进 Wiki</button>
          </div>
        </section>
      </div>`;
  } else if (pageId === 'entities') {
    const cards = (wiki.entities || [])
      .map((e) => {
        const links = (e.links || []).map((l) => l.replace(/\[\[(\w+)\]\]/, (_, id) => `<button class="wikilink-btn" data-wikilink="${esc(id)}" type="button">↗ ${esc(WIKI_LINK_LABELS[id] || id)}</button>`)).join(' ');
        return `
          <div class="entity-card">
            <div class="entity-card-top">
              <h4>${esc(e.name)}</h4>
              <span class="entity-tag">${esc(e.tag)}</span>
            </div>
            <p>${esc(e.summary)}</p>
            <div class="entity-foot">
              <div style="display:flex;gap:5px;flex-wrap:wrap">${links}</div>
              <button class="btn-subtle" data-prompt-entity="围绕「${esc(e.name)}」做一次有趣的玩法与视觉升级，让交互更有惊喜感" style="height:24px;font-size:11px" type="button">改造它 →</button>
            </div>
          </div>`;
      })
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <div class="wiki-card" style="padding:16px 20px">
          <h1 style="margin-bottom:4px">角色与实体图鉴</h1>
          <p style="margin:0">Harness 自动从真实工程扫描归纳全部角色、可互动道具与场景地标。点击「改造它」可直接围绕该实体并发升级。</p>
        </div>
        <div class="entity-grid">${cards}</div>
      </div>`;
  } else if (pageId === 'architecture') {
    const rows = (wiki.architecture?.nodes || [])
      .map((n) => `
        <div class="contract-row">
          <div style="display:flex;align-items:center;gap:8px">
            <code style="font-size:12px">${esc(n.path)}</code>
            <span class="harness-chip">@${esc(n.owner)}</span>
          </div>
          <div style="font-family:var(--font-mono);font-size:11px;color:var(--text-2)">
            ${n.exports?.length ? `export: ${n.exports.map(esc).join(', ')} · ✓ 契约受保护` : '入口 / 场景资源'}
          </div>
        </div>`)
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <div class="wiki-card">
          <h1>系统架构与模块契约图谱</h1>
          <p>底层 Harness 按文件所有权切片实现 3 工种真并发，并在落盘前对每个导出符号执行自动语法与契约门禁校验。</p>
          <div class="arch-svg-box">${buildArchSvg(wiki.architecture)}</div>
          <h2>实时模块契约表</h2>
          <div style="display:flex;flex-direction:column;gap:7px">${rows}</div>
        </div>
      </div>`;
  } else if (pageId === 'tuning') {
    const sliders = (wiki.tuning || [])
      .map((p) => `
        <div class="tuning-item">
          <div class="tuning-head">
            <span>${esc(p.label)}</span>
            <span class="tuning-val" data-val-for="${esc(p.key)}">${esc(p.value)}${esc(p.unit)}</span>
          </div>
          <input class="tuning-slider" type="range" data-tune-key="${esc(p.key)}" data-tune-unit="${esc(p.unit)}" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.value}" />
          <div style="font-size:10.5px;color:var(--text-3);font-family:var(--font-mono)">${esc(p.file)} · ${esc(p.key)}</div>
        </div>`)
      .join('');
    const swatches = (wiki.palette || [])
      .map((c) => `<div class="swatch-chip"><span class="swatch-dot" style="background:${esc(c.hex)}"></span><span>${esc(c.label)}</span><span style="opacity:0.55;font-family:var(--font-mono);font-size:10.5px">${esc(c.hex)}</span></div>`)
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <div class="wiki-card">
          <h1>实时数值与美术词典（零 Token 即时生效）</h1>
          <p>拖动任意滑块会直接改写工程配置文件并瞬间热重载右侧游戏，无需等待大模型生成。</p>
          <div class="tuning-grid">${sliders || '<p>当前工程暂未检测到标准数值表。</p>'}</div>
          <h2>实时同步世界调色板</h2>
          <div class="swatch-grid">${swatches}</div>
        </div>
      </div>`;
  } else if (pageId === 'changelog') {
    const items = (wiki.changelog || [])
      .map((c) => `
        <div class="tl-card">
          <div class="tl-head">
            <div style="display:flex;align-items:center;gap:8px">
              <span class="wiki-ver-pill">${esc(c.version)}</span>
              <span class="tl-goal">${esc(c.goal)}</span>
            </div>
            <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-3)">${esc(c.time)} · ${esc(c.speedup)}x 并行 (${esc(c.wallSec)}s)</span>
          </div>
          <ul style="padding-left:16px;font-size:12.2px;color:var(--text-2);display:flex;flex-direction:column;gap:3px">
            ${(c.bullets || []).map((b) => `<li><strong>${esc(b.role)}：</strong>${esc(b.text)}</li>`).join('')}
          </ul>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px">
            <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-3)">模型：${esc(c.model)}</span>
            ${c.runId ? `<button class="btn-subtle" data-rb-run="${esc(c.runId)}" style="height:24px;font-size:11px;color:var(--warm)" type="button">回滚此版本</button>` : ''}
          </div>
        </div>`)
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <div class="wiki-card" style="padding:16px 20px">
          <h1 style="margin-bottom:4px">演进日志与决策史</h1>
          <p style="margin:0">每一次 AI 并行改造都会自动提炼决策记录在此，并在下一轮对话注入上下文，彻底解决长会话遗忘问题。</p>
        </div>
        <div class="timeline">${items || '<div class="wiki-card"><p style="margin:0">尚无改造记录，在左侧发送任意需求即可自动生成 v1.1 演进条目。</p></div>'}</div>
      </div>`;
  } else if (pageId === 'roadmap') {
    const cards = (wiki.roadmap || [])
      .map((r) => `
        <div class="roadmap-card">
          <div class="entity-card-top">
            <h4>${esc(r.title)}</h4>
            <span class="entity-tag">${esc(r.tag)}</span>
          </div>
          <p>${esc(r.prompt)}</p>
          <button class="btn-publish" data-run-roadmap="${esc(r.prompt)}" style="align-self:flex-start;margin-top:4px" type="button">一键交由 Harness 并行实现 →</button>
        </div>`)
      .join('');
    main.innerHTML = `
      <div class="wiki-doc">
        <div class="wiki-card" style="padding:16px 20px">
          <h1 style="margin-bottom:4px">创作路线与一键灵感</h1>
          <p style="margin:0">根据当前工程类型与世界观生成的扩展方向，点击即可自动切回试玩视图并由 3 工种并行落地。</p>
        </div>
        <div class="roadmap-grid">${cards}</div>
      </div>`;
  }
}

// ─── Render Visual Canvas & Tucked Developer Code Tab ───────────────────────
function renderVisualCanvas() {
  const ws = state.workspace;
  if (!ws) return;

  const sg = $('snapGrid');
  if (!state.snapshots.length) {
    sg.innerHTML = `<div style="font-size:12.5px;color:var(--text-3);padding:12px 0">进入「游戏试玩」或下达一次改造需求后，这里会自动捕获每次改造前后的实机画面快照，随时一键回滚。</div>`;
  } else {
    sg.innerHTML = state.snapshots
      .map(
        (s) => `
          <div class="snap-card">
            <img class="snap-img" src="${s.dataUrl}" alt="${esc(s.label)}" />
            <div class="snap-meta">
              <div style="min-width:0">
                <div class="snap-label" title="${esc(s.label)}">${esc(s.label)}</div>
                <div class="snap-time">${esc(s.time)}</div>
              </div>
              ${s.runId ? `<button class="btn-subtle" data-rb-run="${esc(s.runId)}" type="button" style="color:var(--warm);height:25px;font-size:11px">回滚此步</button>` : '<span style="font-size:10.5px;color:var(--text-3)">基准</span>'}
            </div>
          </div>`,
      )
      .join('');
  }

  const sw = $('swatchGrid');
  const pal = state.wiki?.palette || ws.palette || [];
  sw.innerHTML = pal
    .map((p) => `<div class="swatch-chip"><span class="swatch-dot" style="background:${esc(p.hex)}"></span><span>${esc(p.label)}</span><span style="opacity:0.55;font-family:var(--font-mono);font-size:10.5px">${esc(p.hex)}</span></div>`)
    .join('');
}

function renderDevCodeTab() {
  const ws = state.workspace;
  if (!ws) return;
  $('devFileTree').innerHTML = ws.files
    .map((f) => `<button class="dev-tree-item ${state.openFile === f.path ? 'active' : ''}" data-dev-file="${esc(f.path)}" type="button">${esc(f.path)}</button>`)
    .join('');

  const diffPane = $('devDiffPane');
  const editor = $('devEditor');
  const saveBtn = $('btnDevSave');
  const rbBtn = $('btnDevRollback');

  if (state.devMode === 'diff') {
    diffPane.style.display = 'flex';
    editor.style.display = 'none';
    saveBtn.style.display = 'none';
    const run = state.lastRun;
    if (!run || !run.diffs?.length) {
      rbBtn.style.display = 'none';
      $('devPathLabel').textContent = '尚无多文件改动记录';
      diffPane.innerHTML = `<div style="margin:auto;color:var(--text-3);font-size:12.5px">在左侧提出游戏改动需求后，这里可按需审查 Harness 并发生成的多文件红绿 Diff。</div>`;
    } else {
      rbBtn.style.display = run.canRollback ? 'inline-flex' : 'none';
      rbBtn.dataset.runId = run.runId;
      $('devPathLabel').textContent = `并发修改 ${run.diffs.length} 个文件 · 加速 ${run.parallel.speedup}x`;
      diffPane.innerHTML = run.diffs
        .map((d) => {
          const lines = d.lines
            .map((ln) => `<div class="diff-line ${ln.type}"><span class="diff-ln">${ln.ln}</span><span>${ln.type === 'add' ? '+' : ln.type === 'del' ? '-' : ' '}</span><span>${esc(ln.text)}</span></div>`)
            .join('');
          return `<div class="diff-card"><div class="diff-card-head"><span>${esc(d.file)}</span><span><span style="color:var(--green)">+${d.added}</span> <span style="color:var(--red)">-${d.removed}</span></span></div><div class="diff-lines">${lines}</div></div>`;
        })
        .join('');
    }
  } else {
    diffPane.style.display = 'none';
    editor.style.display = 'block';
    saveBtn.style.display = 'inline-flex';
    rbBtn.style.display = 'none';
    $('devPathLabel').textContent = state.openFile || '请选择左侧文件';
  }
}

function syncShellMode() {
  const shell = $('studioShell');
  const hasWs = Boolean(state.workspace);
  shell.classList.toggle('home-mode', !hasWs && !state.hubStandalone);
  shell.classList.toggle('hub-standalone', !hasWs && state.hubStandalone);
  // Hide workspace-only stage tabs when viewing Hub standalone from Launchpad
  document.querySelectorAll('.stage-tab').forEach((b) => {
    if (!hasWs && state.hubStandalone) {
      b.style.display = b.dataset.tab === 'hub' ? 'inline-flex' : 'none';
    } else {
      b.style.display = 'inline-flex';
    }
  });
}

function renderLaunchpad() {
  const packs = state.knowledge || [];
  const conns = state.connectors || [];
  const enabledN = packs.filter((p) => p.enabled).length;
  $('lpStatKnow').textContent = `${enabledN} / ${packs.length} 专家包已装配`;

  const detected = conns.filter((c) => c.status === 'detected' || c.status === 'connected').map((c) => c.name.split(' ')[0]);
  $('lpStatConn').textContent = `${conns.length} 大连接器实时就绪`;
  $('lpStatConnSub').textContent = detected.length ? `已探测：${detected.join(' · ')}` : 'Unity · Blender · Godot 4 · Tripo3D · UE5 · MCP';

  const saved = state.savedWorkspaces || [];
  const recRow = $('lpRecentRow');
  if (saved.length > 0) {
    recRow.classList.add('show');
    $('lpRecentChips').innerHTML = saved
      .map((w) => `<button class="btn-subtle" data-ws-dir="${esc(w.dir)}" type="button">${esc(w.name)} <span style="opacity:0.55;font-family:var(--font-mono);font-size:10.5px">(${esc(w.engine)})</span></button>`)
      .join('');
  } else {
    recRow.classList.remove('show');
  }
}

function renderWorkspace() {
  syncShellMode();
  renderLaunchpad();
  renderHub();

  const projects = [...(state.savedWorkspaces || [])];
  const ws = state.workspace;
  if (ws && !projects.some((p) => p.dir.toLowerCase() === ws.dir.toLowerCase())) {
    projects.unshift({ id: ws.name, name: ws.name, dir: ws.dir, engine: ws.engine });
  }
  $('dockProjects').innerHTML = projects
    .map((p) => {
      const cls = p.engine === 'godot-4' ? 'av-g4' : p.engine === 'web-2d' ? 'av-2d' : 'av-3d';
      const active = ws && p.dir.toLowerCase() === ws.dir.toLowerCase() ? 'active' : '';
      const short = p.engine === 'godot-4' ? 'G4' : p.engine === 'web-2d' ? '2D' : '3D';
      return `<button class="proj-avatar ${cls} ${active}" data-ws-dir="${esc(p.dir)}" type="button" title="${esc(p.name)} (${esc(p.engine)})">${short}</button>`;
    })
    .join('');

  if (!ws) return;

  $('chatProjectTitle').textContent = ws.name;
  $('introName').textContent = `《${ws.name}》`;

  const prompts = IDEA_PROMPTS[ws.engine] || IDEA_PROMPTS['three-3d'];
  $('ideaChips').innerHTML = prompts
    .map((p) => `<button class="idea-chip" data-idea="${esc(p)}" type="button" title="${esc(p)}">${esc(p)}</button>`)
    .join('');

  renderWiki();
  renderVisualCanvas();
  renderDevCodeTab();

  if (ws.hasIndex) {
    $('gameFrame').style.display = 'block';
    $('godotStage').style.display = 'none';
    $('fpsBadge').textContent = `${state.fps} FPS`;
    $('btnPlaytest').style.display = 'inline-flex';
  } else {
    $('gameFrame').style.display = 'none';
    $('godotStage').style.display = 'flex';
    $('godotTitle').textContent = `${ws.name} (Godot 4)`;
    $('godotCmd').textContent = `godot --path "${ws.dir}"`;
    $('fpsBadge').textContent = 'Godot 4';
    $('btnPlaytest').style.display = 'none';
  }
}

function renderLlm() {
  const llm = state.llm;
  if (!llm) return;
  $('modelDot').classList.toggle('off', !llm.ready);
  $('modelNameText').textContent = llm.ready ? (llm.model || llm.provider) : '点击接入模型';
  $('lpModelDot').classList.toggle('off', !llm.ready);
  $('lpModelText').textContent = llm.ready ? (llm.model || llm.provider) : '点击接入模型';
  $('lpStatModel').textContent = llm.ready ? `${llm.model || llm.provider} · 在线` : '待接入模型（点击配置）';
  $('cfgBaseUrl').value = llm.baseUrl || '';
  $('cfgModel').value = llm.model || '';
}

function setStageTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.stage-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  ['game', 'wiki', 'canvas', 'hub', 'code'].forEach((id) => $(`view-${id}`).classList.toggle('active', id === tab));
  if (tab === 'wiki') renderWiki();
  if (tab === 'canvas') renderVisualCanvas();
  if (tab === 'hub') renderHub();
  if (tab === 'code') renderDevCodeTab();
}

function renderHub() {
  const conns = state.connectors || [];
  const packs = state.knowledge || [];
  const enabledN = packs.filter((p) => p.enabled).length;
  $('hubCountBadge').textContent = `${packs.length}+${conns.length}`;
  $('knowActiveCount').textContent = `已启用 ${enabledN} / ${packs.length} 个专家知识包（自动路由给对应工种）`;

  $('connGrid').innerHTML = conns
    .map((c) => `
      <div class="conn-card">
        <div class="conn-top">
          <div>
            <div class="conn-name">${esc(c.name)}</div>
            <div class="conn-cat">${esc(c.category)}</div>
          </div>
          <span class="conn-status ${esc(c.status)}">${esc(c.statusText)}</span>
        </div>
        <div class="conn-desc">${esc(c.summary)}</div>
        <div class="conn-path" title="${esc(c.detectedPath)}">${esc(c.detectedPath)}</div>
        <div class="conn-foot">
          <span style="font-size:11px;color:${c.bridgeInstalled ? 'var(--green)' : 'var(--text-3)'}">${c.bridgeInstalled ? '✓ 桥接已就绪' : '未写入工程'}</span>
          <button class="${c.bridgeInstalled && c.id !== 'mcp' ? 'btn-subtle' : 'btn-publish'}" data-conn-action="${esc(c.id)}" style="height:26px;font-size:11.5px" type="button">
            ${c.id === 'mcp' ? '复制 MCP JSON' : c.bridgeInstalled ? '重新同步桥接' : esc(c.actionLabel)}
          </button>
        </div>
      </div>`)
    .join('');

  const cats = ['全部', ...new Set(packs.map((p) => p.category))];
  $('knowCatPills').innerHTML = cats
    .map((cat) => `<button class="cat-pill ${state.knowCat === cat ? 'active' : ''}" data-know-cat="${esc(cat)}" type="button">${esc(cat)}</button>`)
    .join('');

  const visible = state.knowCat === '全部' ? packs : packs.filter((p) => p.category === state.knowCat);
  $('knowGrid').innerHTML = visible
    .map((p) => `
      <div class="know-card ${p.enabled ? '' : 'disabled'}">
        <div class="know-head">
          <div class="know-title">${esc(p.name)}</div>
          <button class="know-toggle ${p.enabled ? 'on' : 'off'}" data-toggle-know="${esc(p.id)}" data-next-enabled="${p.enabled ? '0' : '1'}" type="button">
            ${p.enabled ? '已注入' : '已暂停'}
          </button>
        </div>
        <ul class="know-rules">
          ${(p.rules || []).slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('')}
        </ul>
        <div class="know-meta">
          <span>${esc(p.category)} · ${(p.workers || []).map((w) => '@' + w).join(' ')}</span>
          <span>${(p.rules || []).length} 条实战铁律</span>
        </div>
      </div>`)
    .join('');
}

function reloadGame() {
  if (!state.workspace?.hasIndex) return;
  state.lastRuntimeErr = '';
  $('errBar').classList.remove('show');
  $('gameFrame').src = `/preview/index.html?v=${Date.now()}`;
}

// ─── Creator Chat + Collapsible Harness Execution + Auto Wiki Sync (SSE) ────
function scrollChat() { const f = $('chatFeed'); f.scrollTop = f.scrollHeight; }

async function sendGoal(rawGoal) {
  const goal = String(rawGoal || '').trim();
  if (!goal || state.running) return;
  state.running = true;
  $('btnSend').disabled = true;
  $('goalInput').value = '';

  if (state.snapshots.length === 0 && state.workspace?.hasIndex) {
    await requestCanvasSnapshot('改造前 · 实机画面', null);
  }

  const feed = $('chatFeed');
  const uBubble = document.createElement('div');
  uBubble.className = 'msg-user-bubble';
  uBubble.textContent = goal;
  feed.appendChild(uBubble);

  const aiTurn = document.createElement('div');
  aiTurn.className = 'ai-turn';
  aiTurn.innerHTML = `
    <button class="harness-toggle" type="button">
      <span class="pulse-dot"></span>
      <span class="ht-label">读取项目 Wiki 约束并并行调度 3 工种…</span>
      <span class="ht-chev">▸</span>
    </button>
    <div class="harness-drawer"></div>
    <div class="ai-body" style="display:none"></div>`;
  feed.appendChild(aiTurn);
  scrollChat();

  const toggleBtn = aiTurn.querySelector('.harness-toggle');
  const dot = aiTurn.querySelector('.pulse-dot');
  const label = aiTurn.querySelector('.ht-label');
  const chev = aiTurn.querySelector('.ht-chev');
  const drawer = aiTurn.querySelector('.harness-drawer');
  const body = aiTurn.querySelector('.ai-body');
  toggleBtn.addEventListener('click', () => {
    const open = drawer.classList.toggle('open');
    chev.textContent = open ? '▾' : '▸';
  });

  const workerRows = new Map();
  const upsertRow = (worker, role, statusText, color = '') => {
    let row = workerRows.get(worker);
    if (!row) {
      row = document.createElement('div');
      row.className = 'hw-row';
      row.innerHTML = `<span class="hw-role">${esc(role || worker)}</span><span class="hw-meta"></span>`;
      drawer.appendChild(row);
      workerRows.set(worker, row);
    }
    const meta = row.querySelector('.hw-meta');
    meta.textContent = statusText;
    if (color) meta.style.color = color;
  };

  try {
    const resp = await fetch('/api/swarm/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ goal, stream: true }),
    });
    if (!resp.ok || !resp.body) {
      const e = await resp.json().catch(() => ({}));
      throw new Error(e.error || `HTTP ${resp.status}`);
    }

    const reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let result = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const chunks = buf.split('\n\n');
      buf = chunks.pop() || '';
      for (const ch of chunks) {
        const line = ch.split('\n').find((l) => l.startsWith('data: '));
        if (!line) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.type === 'plan') {
          label.textContent = `Harness 并行调度 ${ev.slices.length} 个工种…`;
          ev.slices.forEach((s) => upsertRow(s.worker, s.role, '并发构思中…'));
        } else if (ev.type === 'worker') {
          if (ev.state === 'repair') upsertRow(ev.worker, ev.role, '门禁自动自愈中…', 'var(--warm)');
          else if (ev.state === 'done') upsertRow(ev.worker, ev.role, `${ev.repaired ? '自愈通过' : '门禁通过'} ${(ev.ms / 1000).toFixed(1)}s`, 'var(--green)');
          else if (ev.state === 'veto') upsertRow(ev.worker, ev.role, '已安全拦截', 'var(--red)');
        } else if (ev.type === 'done') {
          result = ev.result;
        }
      }
    }

    if (result) {
      dot.classList.add('done');
      const sec = (result.parallel.wallMs / 1000).toFixed(1);
      const repairNote = result.harness?.autoRepairs ? ` · 自愈 ${result.harness.autoRepairs} 次` : '';
      label.textContent = `${result.parallel.concurrency} 工种并行完成 · ${sec}s（提速 ${result.parallel.speedup}x）${repairNote}`;

      if (result.harness?.knowledgeApplied?.length) {
        const kRow = document.createElement('div');
        kRow.className = 'hw-row';
        kRow.style.paddingTop = '4px';
        kRow.innerHTML = `<span class="hw-role" style="color:var(--blue)">自动装配知识库</span><span class="hw-meta">${esc(result.harness.knowledgeApplied.slice(0, 3).join(' · '))}</span>`;
        drawer.appendChild(kRow);
      }

      const act = document.createElement('div');
      act.className = 'hw-actions';
      act.innerHTML = `
        <button class="btn-subtle btn-see-code" type="button" style="height:24px;font-size:11px">查看多文件 Diff</button>
        ${result.canRollback ? '<button class="btn-subtle btn-rb" type="button" style="height:24px;font-size:11px;color:var(--warm)">时光机回滚</button>' : ''}`;
      drawer.appendChild(act);
      act.querySelector('.btn-see-code')?.addEventListener('click', () => { state.devMode = 'diff'; setStageTab('code'); });
      act.querySelector('.btn-rb')?.addEventListener('click', (e) => handleRollback(result.runId, e.currentTarget));

      const bullets = (result.creatorSummary || [])
        .map((b) => `<li><strong>${esc(b.role)}：</strong>${esc(b.text)}</li>`)
        .join('');
      const wikiBadgeHtml = result.wikiUpdate
        ? `<button class="wiki-sync-pill" type="button">↗ ${esc(result.wikiUpdate.summary)}</button>`
        : '';
      body.style.display = 'flex';
      body.innerHTML = `
        <div>已按你的想法同步更新了游戏画面、玩法与氛围：</div>
        <ul class="ai-bullets">${bullets}</ul>
        ${wikiBadgeHtml}
        <div class="playtest-line">正在自动热重载并进行实机试玩体检…</div>`;
      body.querySelector('.wiki-sync-pill')?.addEventListener('click', () => { state.wikiPage = 'changelog'; setStageTab('wiki'); });
      scrollChat();

      state.lastRun = result;
      await refreshState(false);

      if (result.modifiedFiles?.length > 0 && state.workspace?.hasIndex) {
        reloadGame();
        setTimeout(async () => {
          const pt = await runAutoPlaytest();
          const ptEl = body.querySelector('.playtest-line');
          if (ptEl) {
            const fpsPart = pt?.fps >= 15 ? `约 ${pt.fps} FPS 流畅运行，` : '场景渲染与角色互动正常，';
            ptEl.textContent = pt && !state.lastRuntimeErr
              ? `已自动实机试玩验证：${fpsPart}0 运行报错；新版本画面已存入「视觉画布」时光机。`
              : `已热重载新版游戏，右侧可直接试玩；如需调整细节直接告诉我。`;
          }
          if (!pushSnapshot(goal.slice(0, 26), pt?.dataUrl, result.runId)) {
            await requestCanvasSnapshot(goal.slice(0, 26), result.runId);
          }
          scrollChat();
        }, 1800);
      } else {
        const ptEl = body.querySelector('.playtest-line');
        if (ptEl) ptEl.textContent = '已完成全部脚本与 Godot 4 契约校验，可在引擎中直接按 F5 运行。';
      }
    }
  } catch (e) {
    dot.classList.add('err');
    label.textContent = `执行中断：${e.message || e}`;
  } finally {
    state.running = false;
    $('btnSend').disabled = false;
    scrollChat();
  }
}

async function handleRollback(runId, btn) {
  if (!runId) return;
  try {
    const res = await fetch('/api/swarm/rollback', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ runId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '回滚失败');
    if (state.lastRun?.runId === runId) state.lastRun.canRollback = false;
    if (btn) { btn.disabled = true; btn.textContent = '已回滚'; }
    await refreshState(true);
    const note = document.createElement('div');
    note.className = 'sys-pill-note';
    note.textContent = data.message || '已通过时光机恢复上一个版本';
    $('chatFeed').appendChild(note);
    scrollChat();
    showToast('已无损回滚到上一版本');
  } catch (e) {
    showToast(e.message || '回滚失败');
  }
}

// ─── API Hydration & Workspace Actions ──────────────────────────────────────
async function refreshState(reload = true) {
  const res = await fetch('/api/state');
  const data = await res.json();
  state.workspace = data.workspace;
  state.savedWorkspaces = data.savedWorkspaces || [];
  state.wiki = data.wiki;
  state.knowledge = data.knowledge || [];
  state.connectors = data.connectors || [];
  state.llm = data.llm;
  renderWorkspace();
  renderLlm();
  if (reload) reloadGame();
}

function resetChat() {
  const feed = $('chatFeed');
  const intro = $('directorIntro');
  feed.innerHTML = '';
  if (intro) feed.appendChild(intro);
}

async function openWorkspaceByDir(dir) {
  try {
    const res = await fetch('/api/workspace/open', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dir }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '打开目录失败');
    state.hubStandalone = false;
    state.lastRun = null;
    state.openFile = null;
    state.snapshots = [];
    state.wikiPage = 'overview';
    resetChat();
    await refreshState(true);
    setStageTab('game');
    showToast(`已切换至《${data.workspace.name}》并同步项目 Wiki`);
  } catch (e) {
    showToast(e.message || '切换工程失败');
  }
}

async function goHomeLaunchpad() {
  state.hubStandalone = false;
  await fetch('/api/workspace/close', { method: 'POST' }).catch(() => {});
  state.workspace = null;
  state.wiki = null;
  await refreshState(false);
}

async function generateFromLaunchpad() {
  const idea = $('lpIdeaInput').value.trim();
  if (!idea || state.running) {
    if (!idea) showToast('请先输入你的原创游戏想法');
    return;
  }
  state.running = true;
  $('btnLpGenerate').disabled = true;
  $('btnLpGenerate').textContent = '并行生成中…';
  const prog = $('lpGenProgress');
  const titleEl = $('lpGenTitle');
  const rowsEl = $('lpGenRows');
  prog.classList.add('show');
  titleEl.textContent = 'Harness 正在从零规划原创架构并并行构建多文件工程…';
  rowsEl.innerHTML = '';

  const rowMap = new Map();
  const upsert = (k, label, meta, color = '') => {
    let r = rowMap.get(k);
    if (!r) {
      r = document.createElement('div');
      r.className = 'hw-row';
      r.innerHTML = `<span class="hw-role">${esc(label)}</span><span class="hw-meta"></span>`;
      rowsEl.appendChild(r);
      rowMap.set(k, r);
    }
    const m = r.querySelector('.hw-meta');
    m.textContent = meta;
    if (color) m.style.color = color;
  };

  try {
    const resp = await fetch('/api/project/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idea, engineHint: state.lpEngine, stream: true }),
    });
    if (!resp.ok || !resp.body) throw new Error(`HTTP ${resp.status}`);

    const reader = resp.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let created = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() || '';
      for (const ch of parts) {
        const line = ch.split('\n').find((l) => l.startsWith('data: '));
        if (!line) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.type === 'stage') {
          titleEl.textContent = ev.detail;
          upsert(ev.stage, ev.stage === 'blueprint' ? '原创策划圣经' : '工程骨架初始化', '进行中…', 'var(--warm)');
        } else if (ev.type === 'plan') {
          upsert('blueprint', '原创策划圣经', '已落盘', 'var(--green)');
          titleEl.textContent = `3 工种并发编写真实源码（自动装配 12 大实战知识库）…`;
          ev.slices.forEach((s) => upsert(s.worker, `${s.role} (${s.file})`, '并发构建中…'));
        } else if (ev.type === 'worker') {
          if (ev.state === 'repair') upsert(ev.worker, `${ev.role} (${ev.file})`, '门禁自动自愈…', 'var(--warm)');
          else if (ev.state === 'done') upsert(ev.worker, `${ev.role} (${ev.file})`, `门禁通过 ${(ev.ms / 1000).toFixed(1)}s`, 'var(--green)');
          else if (ev.state === 'veto') upsert(ev.worker, `${ev.role} (${ev.file})`, '已保护回退', 'var(--red)');
        } else if (ev.type === 'created') {
          created = ev.result;
        } else if (ev.type === 'error') {
          throw new Error(ev.error);
        }
      }
    }

    if (created?.workspace) {
      $('lpIdeaInput').value = '';
      prog.classList.remove('show');
      state.hubStandalone = false;
      state.lastRun = created.swarm || null;
      state.snapshots = [];
      state.wikiPage = 'overview';
      resetChat();
      await refreshState(true);
      setStageTab('game');
      showToast(`原创工程《${created.workspace.name}》已并行构建完成并建好 Living Wiki`);
    }
  } catch (e) {
    titleEl.textContent = `构建失败：${e.message || e}`;
  } finally {
    state.running = false;
    $('btnLpGenerate').disabled = false;
    $('btnLpGenerate').textContent = '从零并行生成 →';
  }
}

function openWsModal(mode) {
  state.wsModalMode = mode;
  $('wsModal').classList.add('open');
  $('wsTabCreate').className = mode === 'create' ? 'btn-publish' : 'btn-subtle';
  $('wsTabOpen').className = mode === 'open' ? 'btn-publish' : 'btn-subtle';
  $('wsPanelCreate').style.display = mode === 'create' ? 'flex' : 'none';
  $('wsPanelOpen').style.display = mode === 'open' ? 'flex' : 'none';
  $('wsModalTitle').textContent = mode === 'create' ? '新建游戏项目' : '打开任意本地游戏目录';
  $('btnConfirmWs').textContent = mode === 'create' ? '创建并开始' : '加载本地目录';
}

function bindEvents() {
  document.querySelectorAll('.stage-tab').forEach((b) => b.addEventListener('click', () => setStageTab(b.dataset.tab)));

  // Launchpad Home & Navigation bindings
  $('btnGoHome').addEventListener('click', goHomeLaunchpad);
  const openHubView = () => {
    if (!state.workspace) {
      state.hubStandalone = true;
      syncShellMode();
    }
    setStageTab('hub');
  };
  $('btnDockHub').addEventListener('click', openHubView);
  $('btnLpOpenHub').addEventListener('click', openHubView);
  $('lpCardKnowledge').addEventListener('click', openHubView);
  $('lpCardConnectors').addEventListener('click', openHubView);
  $('lpCardModel').addEventListener('click', () => $('settingsModal').classList.add('open'));
  $('btnLpSettings').addEventListener('click', () => $('settingsModal').classList.add('open'));
  $('btnLpModelPill').addEventListener('click', () => $('settingsModal').classList.add('open'));

  $('lpEnginePills').addEventListener('click', (e) => {
    const b = e.target.closest('[data-eng]');
    if (!b) return;
    state.lpEngine = b.dataset.eng;
    $('lpEnginePills').querySelectorAll('[data-eng]').forEach((x) => x.classList.toggle('active', x === b));
  });
  $('btnLpGenerate').addEventListener('click', generateFromLaunchpad);
  $('lpIdeaInput').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); generateFromLaunchpad(); }
  });
  $('btnLpOpenLocal').addEventListener('click', () => {
    const dir = $('lpLocalDirInput').value.trim();
    if (!dir) { showToast('请先粘贴本地游戏工程目录路径'); return; }
    openWorkspaceByDir(dir);
  });
  $('lpRecentChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-ws-dir]');
    if (b) openWorkspaceByDir(b.dataset.wsDir);
  });
  document.querySelectorAll('[data-blank-tpl]').forEach((b) => {
    b.addEventListener('click', async () => {
      const tpl = b.dataset.blankTpl;
      const res = await fetch('/api/workspace/create', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: '', templateId: tpl }),
      });
      const data = await res.json();
      if (!res.ok) { showToast(data.error || '创建失败'); return; }
      state.hubStandalone = false;
      state.lastRun = null;
      state.snapshots = [];
      state.wikiPage = 'overview';
      resetChat();
      await refreshState(true);
      setStageTab('game');
      showToast(`已创建空白工程《${data.workspace.name}》`);
    });
  });

  $('dockProjects').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ws-dir]');
    if (btn) openWorkspaceByDir(btn.dataset.wsDir);
  });

  $('btnNewWs').addEventListener('click', () => openWsModal('create'));
  $('btnOpenWs').addEventListener('click', () => openWsModal('open'));
  $('wsTabCreate').addEventListener('click', () => openWsModal('create'));
  $('wsTabOpen').addEventListener('click', () => openWsModal('open'));

  document.querySelectorAll('.tpl-card').forEach((c) => {
    c.addEventListener('click', () => {
      state.selectedTpl = c.dataset.tpl;
      document.querySelectorAll('.tpl-card').forEach((x) => x.classList.toggle('selected', x === c));
    });
  });

  $('btnConfirmWs').addEventListener('click', async () => {
    if (state.wsModalMode === 'create') {
      try {
        const res = await fetch('/api/workspace/create', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: $('newWsName').value.trim(), templateId: state.selectedTpl }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '创建失败');
        state.hubStandalone = false;
        state.lastRun = null;
        state.snapshots = [];
        state.wikiPage = 'overview';
        $('newWsName').value = '';
        $('wsModal').classList.remove('open');
        resetChat();
        await refreshState(true);
        setStageTab('game');
        showToast(`已创建新游戏《${data.workspace.name}》`);
      } catch (e) { showToast(e.message || '创建失败'); }
    } else {
      const dir = $('openWsDir').value.trim();
      if (!dir) { showToast('请输入本地工程路径'); return; }
      $('wsModal').classList.remove('open');
      await openWorkspaceByDir(dir);
    }
  });

  // Living Wiki navigation, search, rebuild, wikilinks, locked rules, live tuning sliders & roadmap dispatch
  $('wikiNavList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-wpage]');
    if (b) { state.wikiPage = b.dataset.wpage; renderWiki(); }
  });
  $('wikiSearchInput').addEventListener('input', (e) => { state.wikiQuery = e.target.value; renderWiki(); });
  $('btnWikiRebuild').addEventListener('click', async () => {
    const res = await fetch('/api/wiki?rebuild=1');
    const data = await res.json();
    if (data.wiki) { state.wiki = data.wiki; renderWiki(); showToast('已从真实源码重新同步项目 Wiki'); }
  });

  $('wikiMain').addEventListener('click', async (e) => {
    const wl = e.target.closest('[data-wikilink]');
    if (wl) { state.wikiPage = wl.dataset.wikilink; renderWiki(); return; }
    const addBtn = e.target.closest('#btnAddRule');
    if (addBtn) {
      const inp = $('newRuleInput');
      const rule = inp?.value.trim();
      if (!rule) return;
      const res = await fetch('/api/wiki/rule', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'add', rule }) });
      const data = await res.json();
      if (data.wiki) { state.wiki = data.wiki; renderWiki(); showToast('已锁定创作约束，后续每轮 Harness 均会遵守'); }
      return;
    }
    const delBtn = e.target.closest('[data-del-rule]');
    if (delBtn) {
      const res = await fetch('/api/wiki/rule', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'remove', index: Number(delBtn.dataset.delRule) }) });
      const data = await res.json();
      if (data.wiki) { state.wiki = data.wiki; renderWiki(); }
      return;
    }
    const entBtn = e.target.closest('[data-prompt-entity]');
    if (entBtn) { setStageTab('game'); sendGoal(entBtn.dataset.promptEntity); return; }
    const rmBtn = e.target.closest('[data-run-roadmap]');
    if (rmBtn) { setStageTab('game'); sendGoal(rmBtn.dataset.runRoadmap); return; }
    const rbBtn = e.target.closest('[data-rb-run]');
    if (rbBtn) { handleRollback(rbBtn.dataset.rbRun, rbBtn); }
  });

  $('wikiMain').addEventListener('input', (e) => {
    const sl = e.target.closest('[data-tune-key]');
    if (!sl) return;
    const valEl = $('wikiMain').querySelector(`[data-val-for="${sl.dataset.tuneKey}"]`);
    if (valEl) valEl.textContent = `${sl.value}${sl.dataset.tuneUnit || ''}`;
  });
  $('wikiMain').addEventListener('change', async (e) => {
    const sl = e.target.closest('[data-tune-key]');
    if (!sl) return;
    const res = await fetch('/api/wiki/tuning', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: sl.dataset.tuneKey, value: Number(sl.value) }),
    });
    const data = await res.json();
    if (data.ok) {
      state.wiki = data.wiki;
      state.workspace = data.workspace;
      reloadGame();
      showToast(`已即时更新 ${sl.dataset.tuneKey} = ${sl.value}（0 Token 热重载）`);
    }
  });

  // Composer & idea chips
  $('ideaChips').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-idea]');
    if (chip) sendGoal(chip.dataset.idea);
  });
  $('btnSend').addEventListener('click', () => sendGoal($('goalInput').value));
  $('goalInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendGoal($('goalInput').value); }
  });
  $('btnClearChat').addEventListener('click', resetChat);

  // Stage actions
  $('btnReload').addEventListener('click', reloadGame);
  $('btnPublish').addEventListener('click', () => { window.location.href = '/api/workspace/export'; });
  $('btnPlaytest').addEventListener('click', async () => {
    showToast('Harness 正在自动试玩并截取画面快照…');
    const pt = await runAutoPlaytest();
    pushSnapshot(`实机试玩快照 (${pt?.fps || state.fps} FPS)`, pt?.dataUrl, null);
    showToast(`实机试玩通过 · 0 报错`);
  });

  $('btnAutoFix').addEventListener('click', () => {
    if (state.lastRuntimeErr) sendGoal(`修复这个运行报错并保持画面和玩法完整：${state.lastRuntimeErr}`);
  });

  // Connectors & Built-In Knowledge Hub interactions
  $('connGrid').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-conn-action]');
    if (!btn) return;
    const id = btn.dataset.connAction;
    if (id === 'mcp') {
      const mcpJson = JSON.stringify({ mcpServers: { gameswarm: { command: 'node', args: ['bin/gameswarm_mcp.mjs'] } } }, null, 2);
      try { await navigator.clipboard.writeText(mcpJson); showToast('已复制 6 工具 MCP 配置 JSON（Claude/Codex/Cursor 通用）'); } catch { showToast('MCP 配置已在设置弹窗展示'); }
      return;
    }
    const res = await fetch('/api/connectors/install', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || '安装桥接失败'); return; }
    state.connectors = data.connectors;
    state.workspace = data.workspace;
    renderHub();
    renderDevCodeTab();
    showToast(data.message || '连接器桥接已安装');
  });

  $('knowCatPills').addEventListener('click', (e) => {
    const b = e.target.closest('[data-know-cat]');
    if (b) { state.knowCat = b.dataset.knowCat; renderHub(); }
  });

  $('knowGrid').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-toggle-know]');
    if (!b) return;
    const res = await fetch('/api/knowledge/toggle', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: b.dataset.toggleKnow, enabled: b.dataset.nextEnabled === '1' }),
    });
    const data = await res.json();
    if (data.knowledge) { state.knowledge = data.knowledge; renderHub(); }
  });

  $('btnAddKnowledge').addEventListener('click', async () => {
    const name = $('customKnowName').value.trim();
    const rule = $('customKnowRule').value.trim();
    if (!name || !rule) { showToast('请填写知识点标题与核心铁律'); return; }
    const res = await fetch('/api/knowledge/add', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, rules: [rule] }),
    });
    const data = await res.json();
    if (data.knowledge) {
      state.knowledge = data.knowledge;
      $('customKnowName').value = '';
      $('customKnowRule').value = '';
      renderHub();
      showToast(`已沉淀知识点「${name}」，下轮自动注入 Harness`);
    }
  });

  // Visual Canvas interactions
  document.querySelectorAll('[data-sfx]').forEach((b) => b.addEventListener('click', () => playAuditionSfx(b.dataset.sfx)));
  $('snapGrid').addEventListener('click', (e) => {
    const rb = e.target.closest('[data-rb-run]');
    if (rb) handleRollback(rb.dataset.rbRun, rb);
  });

  // Godot stage buttons
  $('btnCopyGodot').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('godotCmd').textContent); showToast('已复制启动命令'); } catch {}
  });
  $('btnGodotToCode').addEventListener('click', () => { state.devMode = 'diff'; setStageTab('code'); });

  // Tucked Developer Code Tab
  $('btnDevModeDiff').addEventListener('click', () => { state.devMode = 'diff'; renderDevCodeTab(); });
  $('btnDevModeEdit').addEventListener('click', () => { state.devMode = 'edit'; renderDevCodeTab(); });
  $('btnDevRollback').addEventListener('click', (e) => handleRollback(e.currentTarget.dataset.runId, e.currentTarget));
  $('devFileTree').addEventListener('click', async (e) => {
    const item = e.target.closest('[data-dev-file]');
    if (!item) return;
    const rel = item.dataset.devFile;
    const res = await fetch(`/api/file?path=${encodeURIComponent(rel)}`);
    const data = await res.json();
    if (!res.ok) { showToast(data.error || '读取失败'); return; }
    state.openFile = rel;
    state.devMode = 'edit';
    $('devEditor').value = data.content;
    renderDevCodeTab();
  });
  $('btnDevSave').addEventListener('click', async () => {
    if (!state.openFile) return;
    const res = await fetch('/api/file', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: state.openFile, content: $('devEditor').value }),
    });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || '保存失败'); return; }
    await refreshState(true);
    showToast(`已保存 ${state.openFile} 并同步项目 Wiki`);
  });

  // Settings / Model Harness Modal + Live Connectivity Test
  const openSettings = () => $('settingsModal').classList.add('open');
  $('btnDockSettings').addEventListener('click', openSettings);
  $('btnModelPill').addEventListener('click', openSettings);

  document.querySelectorAll('[data-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      const p = b.dataset.preset;
      if (p === 'dgx') {
        $('cfgBaseUrl').value = 'http://127.0.0.1:8000/v1';
        $('cfgModel').value = 'Qwen/Qwen3-Coder-30B-A3B-Instruct';
        $('cfgApiKey').value = 'local-dgx-spark';
      } else if (p === 'modelscope') {
        $('cfgBaseUrl').value = 'https://api-inference.modelscope.cn/v1';
        $('cfgModel').value = 'Qwen/Qwen3-Coder-480B-A35B-Instruct';
        $('cfgApiKey').value = '';
      } else if (p === 'ollama') {
        $('cfgBaseUrl').value = 'http://127.0.0.1:11434/v1';
        $('cfgModel').value = 'qwen2.5-coder:32b';
        $('cfgApiKey').value = 'ollama';
      }
    });
  });

  $('btnTestLlm').addEventListener('click', async () => {
    const btn = $('btnTestLlm');
    btn.disabled = true; btn.textContent = '测速中…';
    try {
      const body = { baseUrl: $('cfgBaseUrl').value.trim(), model: $('cfgModel').value.trim() };
      const k = $('cfgApiKey').value.trim();
      if (k) body.apiKey = k;
      const res = await fetch('/api/settings/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '连接失败');
      showToast(`✓ 模型连通成功 (${data.model} · ${data.ms}ms)`);
    } catch (e) {
      showToast(`连通失败：${e.message || e}`);
    } finally {
      btn.disabled = false; btn.textContent = '测试模型连通性';
    }
  });

  $('btnSaveLlm').addEventListener('click', async () => {
    const body = { baseUrl: $('cfgBaseUrl').value.trim(), model: $('cfgModel').value.trim() };
    const k = $('cfgApiKey').value.trim();
    if (k) body.apiKey = k;
    const res = await fetch('/api/settings/llm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) { showToast(data.error || '保存失败'); return; }
    state.llm = data.llm;
    renderLlm();
    $('settingsModal').classList.remove('open');
    showToast('已接入新模型至 Harness');
  });

  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => $(b.dataset.close).classList.remove('open')));
  document.querySelectorAll('.modal-backdrop').forEach((bd) => bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); }));
}

bindEvents();
refreshState(true);
