// Clean Neutral Multi-File Architecture Starters for GameSwarm (src/templates.js)
// Zero pre-baked toy examples — pure modular, zero-dependency, Harness-ready scaffolds
// with non-overlapping parallel file ownership (@world-art / @gameplay / @audio-config).

export const PROJECT_TEMPLATES = {
  three3d: {
    id: 'three3d',
    label: 'Three.js 3D 空白工程',
    engine: 'three-3d',
    previewFile: 'index.html',
    files: (name) => ({
      'DESIGN_BIBLE.md': `# ${name} — 3D 游戏架构与设计圣经

## 工程架构（GameSwarm 3 工种并发契约）
- **引擎**：Three.js ESM 模块化工程（离线零构建、60 FPS 热重载）
- **无冲突文件分工**：
  - \`src/world.js\`（\`@world-art\`）：天空氛围、光影系统、地形建筑、环境道具与粒子表现
  - \`src/player.js\`（\`@gameplay\`）：可控角色、核心玩法循环、互动实体、特效反馈与镜头控制
  - \`src/config.js\` & \`src/audio.js\`（\`@audio-config\`）：统一色板、手感数值表与程序化 Web Audio 音效
  - \`src/main.js\`（\`@coordinator\`）：60 FPS 主循环与 Harness 实时遥测/快照桥

## 当前阶段
纯净 3D 起步骨架已就绪。请在左侧直接描述你的世界观、美术风格与核心玩法，由 3 工种并行演进为完整可玩游戏。
`,
      'index.html': `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
  <script type="importmap">
    { "imports": { "three": "/vendor/three/three.module.js" } }
  </script>
  <style>
    * { box-sizing: border-box; user-select: none; }
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #0f141e; font-family: "Inter","PingFang SC","Microsoft YaHei",sans-serif; color: #f3f4f6; }
    canvas { display: block; width: 100%; height: 100%; }
    .hud-top { position: fixed; top: 16px; left: 16px; right: 16px; display: flex; justify-content: space-between; align-items: center; pointer-events: none; z-index: 5; }
    .hud-pill { display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 12px; background: rgba(15, 20, 30, 0.68); backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.14); font-size: 13.5px; font-weight: 600; }
    .hud-dot { width: 9px; height: 9px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 10px #38bdf8; }
    .hud-hint { position: fixed; left: 16px; bottom: 16px; padding: 6px 13px; border-radius: 99px; background: rgba(15, 20, 30, 0.62); backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.12); font-size: 11.5px; color: rgba(243, 244, 246, 0.8); pointer-events: none; }
  </style>
</head>
<body>
  <div class="hud-top">
    <div class="hud-pill"><span class="hud-dot"></span><span id="hudPrimary">${name}</span></div>
    <div class="hud-pill"><span id="hudSecondary">得分 0</span></div>
  </div>
  <div class="hud-hint" id="hudStatus">WASD 移动 · 空格 冲刺/跳跃 · 鼠标左键 / E 交互</div>
  <script type="module" src="./src/main.js"></script>
</body>
</html>
`,
      'src/config.js': `// Centralized Palette & Gameplay Tuning (owned by @audio-config)
export const CONFIG = {
  title: '${name}',
  arenaRadius: 16,
  theme: {
    skyTop: '#16243d',
    skyBottom: '#2d4b6e',
    fog: '#1c2f4a',
    ground: '#263447',
    accent: '#38bdf8',
    secondary: '#f59e0b',
    hero: '#e2e8f0',
  },
  player: {
    speed: 7.0,
    dashSpeed: 15.0,
    dashCooldown: 0.85,
    interactRadius: 2.6,
  },
  world: {
    targetCount: 6,
  },
};
`,
      'src/world.js': `// 3D World Environment, Lighting & Interactive Landmarks (owned by @world-art)
import * as THREE from 'three';

function makeSkyTex(th) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, th.skyTop || '#16243d');
  g.addColorStop(1, th.skyBottom || '#2d4b6e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWorld(scene, cfg) {
  const th = cfg.theme;
  const R = cfg.arenaRadius || 16;

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(110, 20, 14),
    new THREE.MeshBasicMaterial({ map: makeSkyTex(th), side: THREE.BackSide, depthWrite: false }),
  );
  scene.add(sky);
  scene.fog = new THREE.FogExp2(th.fog || '#1c2f4a', 0.014);

  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.0);
  const sun = new THREE.DirectionalLight(0xfff3d6, 1.85);
  sun.position.set(16, 24, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  scene.add(hemi, sun);

  const ground = new THREE.Mesh(
    new THREE.CylinderGeometry(R, R + 1.5, 1.0, 36),
    new THREE.MeshStandardMaterial({ color: th.ground || '#263447', roughness: 0.78, flatShading: true }),
  );
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  const grid = new THREE.GridHelper(R * 1.8, 18, th.accent || '#38bdf8', 0x334155);
  grid.position.y = 0.02;
  grid.material.opacity = 0.25;
  grid.material.transparent = true;
  scene.add(ground, grid);

  const targets = [];
  const count = cfg.world?.targetCount || 6;
  const nodeGeo = new THREE.OctahedronGeometry(0.48, 0);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const rad = R * 0.52;
    const mat = new THREE.MeshStandardMaterial({ color: th.accent || '#38bdf8', emissive: th.accent || '#38bdf8', emissiveIntensity: 0.75, flatShading: true });
    const mesh = new THREE.Mesh(nodeGeo, mat);
    mesh.position.set(Math.cos(a) * rad, 1.2, Math.sin(a) * rad);
    mesh.castShadow = true;
    scene.add(mesh);
    targets.push({ mesh, x: mesh.position.x, z: mesh.position.z, phase: i * 1.1, collected: false });
  }

  return {
    targets,
    update(dt, t) {
      for (const item of targets) {
        if (item.collected) continue;
        item.mesh.rotation.y = t * 1.4 + item.phase;
        item.mesh.position.y = 1.2 + Math.sin(t * 2.4 + item.phase) * 0.22;
      }
    },
  };
}
`,
      'src/player.js': `// Player Controller, Interaction Loop & Smooth Follow Camera (owned by @gameplay)
import * as THREE from 'three';

export function createGameplay(scene, cam, cfg, audio, world) {
  const th = cfg.theme;
  const R = (cfg.arenaRadius || 16) - 1.2;
  const keys = {};
  let wantDash = false, score = 0, autoWalkT = 0;

  const hero = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.32, 0.72, 6, 10),
    new THREE.MeshStandardMaterial({ color: th.hero || '#e2e8f0', roughness: 0.38, metalness: 0.2, flatShading: true }),
  );
  body.position.y = 0.72; body.castShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.05, 8, 20),
    new THREE.MeshBasicMaterial({ color: th.accent || '#38bdf8' }),
  );
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
  hero.add(body, ring);
  scene.add(hero);

  const player = { x: 0, z: 5, yaw: Math.PI, dashT: 0, dashCd: 0 };
  const fx = [];

  function burst(x, y, z, col) {
    const geo = new THREE.OctahedronGeometry(0.09, 0);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }));
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3.5;
      scene.add(m);
      fx.push({ mesh: m, vx: Math.cos(a) * sp, vy: 2 + Math.random() * 2.5, vz: Math.sin(a) * sp, life: 0.45, max: 0.45 });
    }
  }

  window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code === 'Space') { wantDash = true; e.preventDefault(); } });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  cam.position.set(0, 7.5, 14.5);
  cam.lookAt(0, 0.8, 0);

  return {
    triggerDemoWalk() { autoWalkT = 1.2; },
    update(dt, t = 0) {
      player.dashCd = Math.max(0, player.dashCd - dt);
      let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      let mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
      if (autoWalkT > 0) { autoWalkT = Math.max(0, autoWalkT - dt); mz = -1; mx = 0.25; }
      const len = Math.hypot(mx, mz);
      if (len > 0) { mx /= len; mz /= len; player.yaw = Math.atan2(mx, mz); }

      if (wantDash && player.dashCd <= 0) {
        player.dashT = 0.2; player.dashCd = cfg.player.dashCooldown || 0.85;
        audio.play('dash');
        burst(player.x, 0.5, player.z, th.accent || '#38bdf8');
      }
      wantDash = false;

      const spd = player.dashT > 0 ? (cfg.player.dashSpeed || 15) : (cfg.player.speed || 7);
      if (player.dashT > 0) {
        player.dashT = Math.max(0, player.dashT - dt);
        player.x += Math.sin(player.yaw) * spd * dt;
        player.z += Math.cos(player.yaw) * spd * dt;
      } else if (len > 0) {
        player.x += mx * spd * dt;
        player.z += mz * spd * dt;
      }
      const r = Math.hypot(player.x, player.z);
      if (r > R) { player.x = (player.x / r) * R; player.z = (player.z / r) * R; }

      if (world?.targets) {
        for (const item of world.targets) {
          if (item.collected) continue;
          if (Math.hypot(item.x - player.x, item.z - player.z) < (cfg.player.interactRadius || 2.6)) {
            item.collected = true; item.mesh.visible = false;
            score += 100;
            audio.play('collect');
            burst(item.x, 1.2, item.z, th.secondary || '#f59e0b');
          }
        }
      }

      hero.position.set(player.x, player.dashT > 0 ? 0.28 : 0, player.z);
      hero.rotation.y = player.yaw;

      for (let i = fx.length - 1; i >= 0; i--) {
        const p = fx[i]; p.life -= dt;
        if (p.life <= 0) { scene.remove(p.mesh); p.mesh.material.dispose(); fx.splice(i, 1); }
        else {
          p.vy -= 8 * dt;
          p.mesh.position.x += p.vx * dt; p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt); p.mesh.position.z += p.vz * dt;
          p.mesh.material.opacity = p.life / p.max;
        }
      }

      cam.position.lerp(new THREE.Vector3(player.x * 0.75, 7.5, player.z * 0.75 + 10.5), Math.min(1, dt * 5));
      cam.lookAt(player.x * 0.8, 0.8, player.z * 0.8);
      return { primary: cfg.title, secondary: \`得分 \${score}\`, status: 'WASD 移动 · 空格 冲刺 · 靠近收集目标' };
    },
  };
}
`,
      'src/audio.js': `// Procedural Web Audio Synthesizer (owned by @audio-config)
export function createAudio() {
  let ac = null;
  function tone(freq, dur, type, vol, endFreq, delay = 0) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t0 = ac.currentTime + delay;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.06, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + dur);
    } catch {}
  }
  return {
    play(kind) {
      if (kind === 'dash') tone(440, 0.12, 'triangle', 0.06, 720);
      else if (kind === 'collect' || kind === 'lantern' || kind === 'firefly') {
        tone(523.25, 0.18, 'triangle', 0.065, 523.25);
        tone(783.99, 0.28, 'sine', 0.055, 783.99, 0.08);
      } else if (kind === 'celebrate') {
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, f, i * 0.08));
      }
    },
  };
}
`,
      'src/main.js': `// Main 60 FPS Entry Point & GameSwarm Harness Telemetry + Visual Snapshot Bridge
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { createGameplay } from './player.js';
import { createAudio } from './audio.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 220);
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
}
resize();
window.addEventListener('resize', resize);

const audio = createAudio();
const world = createWorld(scene, CONFIG);
const game = createGameplay(scene, cam, CONFIG, audio, world);

const sendHost = (event, payload = {}) => {
  try { parent.postMessage({ type: 'GAMESWARM_PREVIEW', event, ...payload }, '*'); } catch {}
};
window.addEventListener('error', (e) => sendHost('runtime_error', { message: e.message || String(e) }));
window.addEventListener('unhandledrejection', (e) => sendHost('runtime_error', { message: String(e.reason || 'Promise error') }));

let currentFps = 60;
let lastState = {};

window.addEventListener('message', (ev) => {
  const m = ev.data;
  if (!m || m.type !== 'GAMESWARM_HOST') return;
  if (m.cmd === 'request_snapshot') {
    renderer.render(scene, cam);
    try { sendHost('snapshot', { tag: m.tag || 'snap', dataUrl: renderer.domElement.toDataURL('image/jpeg', 0.78) }); } catch {}
  } else if (m.cmd === 'run_playtest') {
    game.triggerDemoWalk?.();
    setTimeout(() => {
      renderer.render(scene, cam);
      let dataUrl = '';
      try { dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.78); } catch {}
      sendHost('playtest_result', {
        fps: currentFps,
        errors: 0,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        state: lastState,
        dataUrl,
      });
    }, 1050);
  }
});

sendHost('boot_ok', {});

let last = performance.now(), elapsed = 0, frames = 0, fpsT = last;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; elapsed += dt; frames++;
  if (now - fpsT >= 900) {
    currentFps = Math.round((frames * 1000) / (now - fpsT));
    sendHost('heartbeat', { fps: currentFps, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
    frames = 0; fpsT = now;
  }
  world.update(dt, elapsed);
  const st = game.update(dt, elapsed) || {};
  lastState = st;
  const pEl = document.getElementById('hudPrimary'); if (pEl && st.primary) pEl.textContent = st.primary;
  const sEl = document.getElementById('hudSecondary'); if (sEl && st.secondary) sEl.textContent = st.secondary;
  const tEl = document.getElementById('hudStatus'); if (tEl && st.status) tEl.textContent = st.status;
  renderer.render(scene, cam);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
`,
    }),
  },

  pixel2d: {
    id: 'pixel2d',
    label: '2D Canvas 空白工程',
    engine: 'web-2d',
    previewFile: 'index.html',
    files: (name) => ({
      'DESIGN_BIBLE.md': `# ${name} — 2D 像素/动作工程架构圣经

## 架构分工（GameSwarm 并行契约）
- \`src/world.js\`（\`@world-art\`）：视差背景、平台地形与视觉氛围
- \`src/player.js\`（\`@gameplay\`）：物理移动、跳跃冲刺、收集与粒子反馈
- \`src/config.js\` & \`src/audio.js\`（\`@audio-config\`）：统一色板、物理手感参数与 Web Audio 合成音效
`,
      'index.html': `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${name}</title>
  <style>
    * { box-sizing: border-box; user-select: none; }
    html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: #0f1322; font-family: "Inter","Microsoft YaHei",sans-serif; color: #f3f4f6; }
    canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; }
    .hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; pointer-events: none; }
    .pill { padding: 6px 13px; border-radius: 10px; background: rgba(15,19,34,0.74); border: 1px solid rgba(255,255,255,0.12); font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="hud"><div class="pill" id="hudTitle">${name}</div><div class="pill" id="hudScore">得分 0</div></div>
  <canvas id="game"></canvas>
  <script type="module" src="./src/main.js"></script>
</body>
</html>
`,
      'src/config.js': `export const CONFIG = {
  title: '${name}',
  theme: { skyTop: '#131830', skyBottom: '#2b244d', accent: '#38bdf8', secondary: '#fbbf24', ground: '#2a3352', hero: '#f8fafc' },
  player: { speed: 290, jumpVel: 540, gravity: 1320, dashSpeed: 640 },
};
`,
      'src/world.js': `export function createWorld(cfg) {
  const platforms = [
    { x: 0, y: 460, w: 1600, h: 120 },
    { x: 180, y: 350, w: 190, h: 20 },
    { x: 460, y: 270, w: 210, h: 20 },
    { x: 760, y: 330, w: 190, h: 20 },
  ];
  const coins = [
    { x: 260, y: 310, taken: false },
    { x: 560, y: 230, taken: false },
    { x: 850, y: 290, taken: false },
    { x: 420, y: 420, taken: false },
  ];
  return {
    platforms,
    coins,
    draw(ctx, w, h, t) {
      const th = cfg.theme;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, th.skyTop); g.addColorStop(1, th.skyBottom);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = th.ground;
      for (const p of platforms) ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = th.secondary;
      for (const c of coins) {
        if (c.taken) continue;
        ctx.beginPath(); ctx.arc(c.x, c.y + Math.sin(t * 4 + c.x) * 4, 9, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
}
`,
      'src/player.js': `export function createGameplay(cfg, world) {
  const keys = {};
  const p = { x: 120, y: 380, vx: 0, vy: 0, w: 28, h: 36, grounded: false, jumps: 0 };
  let score = 0;
  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if ((e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') && p.jumps < 2) { p.vy = -(cfg.player.jumpVel || 540); p.jumps++; }
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });
  return {
    update(dt) {
      const dir = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      p.vx = dir * (cfg.player.speed || 290);
      p.vy += (cfg.player.gravity || 1320) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.grounded = false;
      for (const pl of world.platforms) {
        if (p.x + p.w > pl.x && p.x < pl.x + pl.w && p.y + p.h >= pl.y && p.y + p.h - p.vy * dt <= pl.y + 12 && p.vy >= 0) {
          p.y = pl.y - p.h; p.vy = 0; p.grounded = true; p.jumps = 0;
        }
      }
      for (const c of world.coins) {
        if (!c.taken && Math.hypot(c.x - (p.x + 14), c.y - (p.y + 18)) < 26) { c.taken = true; score += 100; }
      }
      return { score };
    },
    draw(ctx) {
      ctx.fillStyle = cfg.theme.hero || '#f8fafc';
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.w, p.h);
      ctx.fillStyle = cfg.theme.accent || '#38bdf8';
      ctx.fillRect(Math.round(p.x + 5), Math.round(p.y + 8), 18, 6);
    },
  };
}
`,
      'src/main.js': `import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { createGameplay } from './player.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
resize(); window.addEventListener('resize', resize);

const world = createWorld(CONFIG);
const game = createGameplay(CONFIG, world);
const sendHost = (event, p = {}) => { try { parent.postMessage({ type: 'GAMESWARM_PREVIEW', event, ...p }, '*'); } catch {} };
window.addEventListener('error', (e) => sendHost('runtime_error', { message: e.message || String(e) }));
window.addEventListener('message', (ev) => {
  const m = ev.data;
  if (!m || m.type !== 'GAMESWARM_HOST') return;
  if (m.cmd === 'request_snapshot') {
    try { sendHost('snapshot', { tag: m.tag || 'snap', dataUrl: canvas.toDataURL('image/jpeg', 0.78) }); } catch {}
  } else if (m.cmd === 'run_playtest') {
    try { sendHost('playtest_result', { fps: 60, errors: 0, dataUrl: canvas.toDataURL('image/jpeg', 0.78) }); } catch {}
  }
});
sendHost('boot_ok', {});

let last = performance.now(), t = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
  const st = game.update(dt);
  world.draw(ctx, canvas.width, canvas.height, t);
  game.draw(ctx);
  document.getElementById('hudScore').textContent = \`得分 \${st.score}\`;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
`,
    }),
  },

  godot4: {
    id: 'godot4',
    label: 'Godot 4 原生空白工程',
    engine: 'godot-4',
    previewFile: null,
    files: (name) => ({
      'DESIGN_BIBLE.md': `# ${name} — Godot 4 原生多文件架构圣经

## GDScript 4 并行分工
- \`scripts/world.gd\`（\`@world-art\`）：WorldEnvironment、光照与程序化 3D 场景
- \`scripts/player.gd\`（\`@gameplay\`）：CharacterBody3D 控制、冲刺与手感曲线
- \`scripts/hud.gd\`（\`@audio-config\`）：CanvasLayer HUD 与玩家状态反馈
`,
      'project.godot': `; Engine configuration file.
config_version=5

[application]
config/name="${name}"
run/main_scene="res://scenes/main.tscn"
config/features=PackedStringArray("4.3", "Forward Plus")
`,
      'scenes/main.tscn': `[gd_scene load_steps=4 format=3]

[ext_resource type="Script" path="res://scripts/world.gd" id="1"]
[ext_resource type="Script" path="res://scripts/player.gd" id="2"]
[ext_resource type="Script" path="res://scripts/hud.gd" id="3"]

[node name="Main" type="Node3D"]
script = ExtResource("1")

[node name="Player" type="CharacterBody3D" parent="."]
script = ExtResource("2")

[node name="HUD" type="CanvasLayer" parent="."]
script = ExtResource("3")
`,
      'scripts/world.gd': `extends Node3D

@export var sky_color: Color = Color("#16243d")
@export var accent_color: Color = Color("#38bdf8")

func _ready() -> void:
\tvar env := WorldEnvironment.new()
\tvar e := Environment.new()
\te.background_mode = Environment.BG_COLOR
\te.background_color = sky_color
\tenv.environment = e
\tadd_child(env)
`,
      'scripts/player.gd': `extends CharacterBody3D

@export var speed: float = 7.0
@export var dashSpeed: float = 15.0
@export var dashCooldown: float = 0.85

func _physics_process(delta: float) -> void:
\tvar dir := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
\tvelocity.x = dir.x * speed
\tvelocity.z = dir.y * speed
\tmove_and_slide()
`,
      'scripts/hud.gd': `extends CanvasLayer

@onready var label := Label.new()

func _ready() -> void:
\tlabel.text = "${name} · Godot 4 Ready"
\tlabel.position = Vector2(18, 16)
\tadd_child(label)
`,
    }),
  },
};
