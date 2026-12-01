// GameSwarm Battle-Tested Game Engineering Knowledge Engine (src/knowledge.js)
// 12 distilled production Skill Packs auto-routed into parallel Harness workers (@world-art / @gameplay / @audio-config)
// based on creator intent, active engine, and pinned user preferences.
import fs from 'node:fs';
import path from 'node:path';

export const BUILTIN_KNOWLEDGE_PACKS = [
  {
    id: 'visual-lighting-pbr',
    name: '视觉光影与大气层次 (PBR / Sunset / Glow)',
    category: '视觉美术',
    workers: ['world-art', 'audio-config'],
    engines: ['three-3d', 'godot-4', 'unity'],
    keywords: ['光影', '天空', '日落', '夜', '极光', '氛围', '灯笼', '雾', '云', '雪', '水', '秋', '樱花', '熔岩', '霓虹', 'light', 'sky', 'glow', 'fog'],
    pinnedByDefault: true,
    summary: '三点光+半球光色温分离、ACESFilmic 曝光、地平线同色指数雾、柔光辉光精灵与前景/中景/远景三层明度对比。',
    rules: [
      '严禁纯黑死影：使用 HemisphereLight（冷天空色 + 暖地面反弹色）配合暖色主光 DirectionalLight 与冷色补光形成冷暖对比。',
      '色调映射与雾效统一：启用 ACESFilmicToneMapping（exposure 1.05~1.20），FogExp2 颜色严格对齐天空渐变地平线色，制造自然空气透视。',
      '轻量级电影辉光：为灯笼、萤火虫、灯塔与落日叠加径向渐变 AdditiveBlending Sprite 光晕，不依赖重型后处理也能出柔和通透光感。',
      '构图锚点：远景必须有清晰地标剪影（灯塔/太阳/山峰/高塔），水面保留太阳/月光倒影带与缓慢波浪呼吸感。',
    ],
  },
  {
    id: 'game-feel-juice',
    name: '动作手感与打击反馈 (Game Feel & Juice)',
    category: '核心玩法',
    workers: ['gameplay', 'audio-config'],
    engines: ['three-3d', 'web-2d', 'godot-4', 'unity'],
    keywords: ['手感', '冲刺', '跳跃', '打击', '移动', '速度', '粒子', '拖尾', '连击', '镜头', '交互', '捕捉', 'dash', 'jump', 'feel', 'combat'],
    pinnedByDefault: true,
    summary: '输入缓冲、土狼时间、冲刺无敌帧与起跳/落地微弹、帧率无关指数平滑镜头跟随、粒子爆发与微震反馈。',
    rules: [
      '帧率无关平滑插值：镜头与转向平滑使用 Math.min(1, dt * k) 或 1 - Math.exp(-k * dt)，绝不把固定帧系数写死在 60 FPS。',
      '动作有起承转合：冲刺/交互/捕捉瞬间同时触发（位移弧线/弹跳 + 粒子星尘爆发 + 音效 + 轻度镜头回弹），绝不干瘪瞬移。',
      '宽容交互判定：收集/点灯/跳跃给予略大于视觉模型的友好判定半径（+15%~25%），确保玩家操作跟手不憋屈。',
      '零延迟响应：按键按下当帧即给出视觉与听觉起步反馈，不让冷却与动画僵直吞掉玩家输入。',
    ],
  },
  {
    id: 'scene-physics-audit',
    name: '3D 场景几何与零穿模体检',
    category: '工程质量',
    workers: ['world-art', 'gameplay'],
    engines: ['three-3d', 'godot-4', 'unity'],
    keywords: ['地面', '建筑', '碰撞', '穿模', '闪烁', '悬空', '地形', '障碍', '岛', 'collision', 'physics', 'ground'],
    pinnedByDefault: true,
    summary: '严防道具悬空、严防共面 Z-Fighting 闪烁、严控边界软回推与紧凑阴影视锥。',
    rules: [
      '接地铁律：树干、建筑、岩石、灯柱底座必须严密贴地（y=0 或微埋 -0.05），严禁出现视觉悬空。',
      '消除共面闪烁（Z-Fighting）：禁止两张平坦网格叠在完全相同的 y 高度；路面/水面反光/光环至少错开 0.03~0.08m。',
      '可玩边界保护：角色位置严格钳制在岛屿/场地安全半径内，防止掉出世界或卡死在场景角落。',
      '阴影防爬行：方向光阴影相机 frustum 紧贴可玩区域（±22m），避免阴影分辨率浪费和边缘抖动。',
    ],
  },
  {
    id: 'stylized-toon-shader',
    name: '二次元卡通渲染与 SDF 描边精要',
    category: '视觉美术',
    workers: ['world-art'],
    engines: ['three-3d', 'godot-4', 'unity', 'unreal'],
    keywords: ['卡通', '二次元', '描边', '三渲二', '赛璐璐', '吉卜力', 'toon', 'cel', 'anime', 'outline', 'shader'],
    pinnedByDefault: false,
    summary: '球体法线平滑面部阴影、三段明暗阶梯过渡（亮面/暖过渡带/冷暗部）、反壳描边与边缘轮廓光。',
    rules: [
      '三段卡通明暗阶梯：阴影边界加入 5%~10% 暖饱和过渡带（本村光影法），暗部偏冷紫/冷蓝而非脏灰。',
      '反壳描边规范：使用平滑法线外扩背面网格绘制描边，粗细随视距温和收敛，避免尖角炸裂。',
      '面部与关键剪影保护：角色头肩轮廓优先保证边缘光（Rim Light）分离，不被背景同色吞没。',
    ],
  },
  {
    id: 'character-rig-motion',
    name: '角色模块化装配与次级动态',
    category: '角色动画',
    workers: ['gameplay'],
    engines: ['three-3d', 'godot-4', 'unity'],
    keywords: ['角色', '狐狸', '模型', '动画', '尾巴', '围巾', '武器', '骨骼', '行走', 'rig', 'character', 'anim'],
    pinnedByDefault: false,
    summary: '显式挂点 Pivot 层级（手部/尾巴/围巾/武器）、程序化次级摆动与无滑步移动同步。',
    rules: [
      '显式挂点层级：手提灯笼/武器/尾巴/围巾各自挂在独立 Pivot Group 下，围绕真实关节轴旋转，绝不整体硬贴。',
      '速度驱动次级动态：行走时身体节奏微弹、尾巴与提灯按速度频率摆动，静止时保留柔和呼吸律动。',
      '角色朝向一致：统一移动向量 atan2(mx, mz) 与模型正向，避免倒走或侧滑。',
    ],
  },
  {
    id: 'procedural-audio-mix',
    name: '程序化 Web Audio 混音与防爆音规范',
    category: '音频体验',
    workers: ['audio-config'],
    engines: ['three-3d', 'web-2d'],
    keywords: ['音效', '声音', '音乐', '风铃', '八音盒', '重低音', 'audio', 'sfx', 'sound', 'bgm'],
    pinnedByDefault: true,
    summary: '首次交互解锁音频、15-20ms 柔和起音包络防咔哒爆音、五声音阶和弦与 ±6% 音高微抖防机械重复。',
    rules: [
      '消除咔哒爆音：所有 Oscillator 增益包络必须从 0.001 在 15~20ms 线性爬升至峰值，再指数衰减至 0.0008 后停止。',
      '和谐音阶设计：治愈/探索类交互优先使用大调五声音阶（C5-D5-E5-G5-A5-C6）叠层泛音，避免刺耳高频锯齿波。',
      '防连发疲劳：高频触发音效加入 ±5% 随机音高抖动并控制单声部增益 <= 0.08，多音效叠加绝不削波失真。',
    ],
  },
  {
    id: 'pixel-sprite-stack',
    name: '2D 像素与伪 3D 精灵堆叠技法',
    category: '2D / 像素',
    workers: ['world-art', 'gameplay'],
    engines: ['web-2d'],
    keywords: ['像素', '2d', '平台', '视差', '精灵', '堆叠', 'pixel', 'sprite', 'canvas', 'platformer'],
    pinnedByDefault: false,
    summary: '像素网格对齐、imageSmoothingEnabled=false、多层视差景深与高可读性剪影色阶分层。',
    rules: [
      '锐利像素呈现：关闭抗锯齿平滑，所有角色/平台坐标按整数像素取整渲染，杜绝半像素糊边。',
      '三层视差景深：远景天空 0.1x、中景建筑/山脉 0.4x、前景玩法层 1.0x，明度对比集中在玩法主体与收集物。',
      '爽快平台手感：支持二段跳、土狼时间（离地 0.12s 内仍可起跳）与冲刺残影队列。',
    ],
  },
  {
    id: 'ai-npc-soul',
    name: 'AI NPC 量化状态机与记忆驱动玩法',
    category: 'AI NPC',
    workers: ['gameplay'],
    engines: ['three-3d', 'web-2d', 'godot-4', 'unity'],
    keywords: ['npc', '村民', '伙伴', '对话', '记忆', '情绪', 'ai', '好感', '剧情', 'quest'],
    pinnedByDefault: false,
    summary: '量化情感维度（信任/心情/警觉）+ 情景记忆 + 规则门禁，让 NPC 真正改变世界与机制而非空壳聊天。',
    rules: [
      '拒绝纯聊天空壳：每个 NPC 必须持有可量化状态（如 trust 0~100、mood、memory[]），状态变化直接解锁真实玩法奖励或路线。',
      '规则门禁先行：NPC 行动决策先过确定性规则校验（冷却、位置、道具条件），再输出自然语言台词。',
    ],
  },
  {
    id: 'webgl-perf-budget',
    name: 'WebGL 60 FPS 性能预算与零内存泄漏',
    category: '性能优化',
    workers: ['world-art', 'gameplay'],
    engines: ['three-3d', 'web-2d'],
    keywords: ['性能', '帧率', '卡顿', '优化', '流畅', '内存', 'fps', 'perf', 'lag', '粒子'],
    pinnedByDefault: true,
    summary: '复用共享 Geometry/Material、临时粒子到期必须 dispose、限制 DPR<=2、热循环零 GC 分配。',
    rules: [
      'GPU 资源防泄漏：所有临时特效/粒子移除出 scene 时必须同步调用 material.dispose()，几何体尽量在模块初始化时共享复用。',
      '渲染开销预算：devicePixelRatio 上限锁定为 2，阴影贴图 512~1024，动态点光源总数控制在 8 盏以内确保集显流畅 60 FPS。',
    ],
  },
  {
    id: 'godot4-best-practices',
    name: 'Godot 4 原生 GDScript 工程规范',
    category: '引擎规范',
    workers: ['world-art', 'gameplay', 'audio-config'],
    engines: ['godot-4'],
    keywords: ['godot', 'gdscript', 'tscn', '节点', '信号'],
    pinnedByDefault: true,
    summary: '严格使用 Godot 4 现代 API（CharacterBody3D / @export / await / move_and_slide()），零 Godot 3 遗留语法。',
    rules: [
      '强制 Godot 4 API：角色使用 CharacterBody3D + 无参 move_and_slide()，导出变量用 @export var，异步用 await，禁用 KinematicBody/Spatial/yield。',
      '信号解耦：player.gd、world.gd 与 hud.gd 之间优先通过 signal 与标准节点路径通信，保持可独立单测与热重载。',
    ],
  },
  {
    id: 'unity-urp-standards',
    name: 'Unity C# URP 数据驱动工程规范',
    category: '引擎规范',
    workers: ['world-art', 'gameplay', 'audio-config'],
    engines: ['unity'],
    keywords: ['unity', 'c#', 'urp', 'prefab', 'scriptableobject'],
    pinnedByDefault: false,
    summary: 'ScriptableObject 数值解耦、FixedUpdate 物理步进、Update 零 GetComponent 分配与 URP 材质规范。',
    rules: [
      '物理与输入分离：输入采样与动画在 Update()，刚体与角色物理步进在 FixedUpdate()，禁止在 Update() 内调用 GameObject.Find 或 GetComponent。',
      '数据驱动配置：所有色板、移速、冷却参数集中存入 ScriptableObject（SwarmWorldConfig），支持热调与 Project Wiki 同步。',
    ],
  },
  {
    id: 'tripo-blender-3d-pipeline',
    name: 'Tripo3D + Blender 3D 资产规范化管线',
    category: '3D 资产',
    workers: ['world-art', 'gameplay'],
    engines: ['three-3d', 'godot-4', 'unity', 'unreal'],
    keywords: ['blender', 'tripo', 'glb', 'gltf', '3d模型', '建模', '资产', '贴图', 'pbr'],
    pinnedByDefault: false,
    summary: '图生3D参考优先、Y-up +Z 朝前、脚底归零原点、游戏面数预算（主角<15k / 道具<3k）与 GLB 质检。',
    rules: [
      '3D 导出归一化：所有 Blender / Tripo3D 产出的 .glb 资产必须统一为 Y-up、正面朝 +Z、脚底贴齐原点 y=0、应用全部缩放变换（Apply Scale）。',
      '游戏面数与材质预算：主角模型 <15,000 三角面，环境道具 <3,000 面；Albedo 为 sRGB，Roughness/Metallic/Normal 为 Linear 空间。',
    ],
  },
];

function customPacksPath(wsDir) {
  return path.join(path.resolve(wsDir), '.gameswarm', 'knowledge.json');
}

function loadWorkspaceKnowledgePrefs(wsDir) {
  try {
    const fp = customPacksPath(wsDir);
    if (fs.existsSync(fp)) return JSON.parse(fs.readFileSync(fp, 'utf8'));
  } catch { /* ignore */ }
  return { disabledIds: [], pinnedIds: [], customPacks: [] };
}

function saveWorkspaceKnowledgePrefs(wsDir, prefs) {
  const fp = customPacksPath(wsDir);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, JSON.stringify(prefs, null, 2), 'utf8');
}

export function listKnowledgePacks(wsDir) {
  const prefs = wsDir ? loadWorkspaceKnowledgePrefs(wsDir) : { disabledIds: [], pinnedIds: [], customPacks: [] };
  const disabled = new Set(prefs.disabledIds || []);
  const pinned = new Set(prefs.pinnedIds || []);
  const all = [...BUILTIN_KNOWLEDGE_PACKS, ...(prefs.customPacks || [])];
  return all.map((p) => ({
    ...p,
    enabled: !disabled.has(p.id),
    pinned: pinned.has(p.id) || (p.pinnedByDefault && !disabled.has(p.id)),
  }));
}

export function toggleKnowledgePack(wsDir, packId, enabled) {
  const prefs = loadWorkspaceKnowledgePrefs(wsDir);
  const dis = new Set(prefs.disabledIds || []);
  if (enabled) dis.delete(packId);
  else dis.add(packId);
  prefs.disabledIds = [...dis];
  saveWorkspaceKnowledgePrefs(wsDir, prefs);
  return listKnowledgePacks(wsDir);
}

export function addCustomKnowledgePack(wsDir, { name, category = '团队自定义', workers = ['world-art', 'gameplay', 'audio-config'], rules = [] }) {
  const cleanName = String(name || '').trim();
  const cleanRules = (Array.isArray(rules) ? rules : String(rules || '').split('\n')).map((s) => s.trim()).filter(Boolean);
  if (!cleanName || !cleanRules.length) throw new Error('请填写知识点名称与至少一条工程规则');
  const prefs = loadWorkspaceKnowledgePrefs(wsDir);
  const id = `custom-${Date.now().toString(36)}`;
  prefs.customPacks = prefs.customPacks || [];
  prefs.customPacks.push({
    id,
    name: cleanName,
    category,
    workers,
    engines: ['three-3d', 'web-2d', 'godot-4', 'unity', 'unreal', 'generic'],
    keywords: [cleanName.toLowerCase()],
    pinnedByDefault: true,
    custom: true,
    summary: cleanRules[0].slice(0, 68),
    rules: cleanRules,
  });
  saveWorkspaceKnowledgePrefs(wsDir, prefs);
  return listKnowledgePacks(wsDir);
}

// ─── Smart Per-Worker Knowledge Auto-Router (Injected into Harness!) ─────────
export function routeKnowledgeForWorker({ wsDir, worker, goal, engine }) {
  const packs = listKnowledgePacks(wsDir).filter((p) => p.enabled);
  const q = String(goal || '').toLowerCase();

  const scored = packs
    .filter((p) => !p.workers?.length || p.workers.includes(worker))
    .map((p) => {
      let score = 0;
      if (p.custom) score += 6;
      if (p.engines?.includes(engine)) score += 3;
      if (p.pinned) score += 2;
      for (const kw of p.keywords || []) {
        if (q.includes(kw.toLowerCase())) score += 4;
      }
      return { pack: p, score };
    })
    .filter((x) => x.score >= 4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const selected = scored.map((x) => x.pack);
  const promptBlock = selected.length
    ? '【GameSwarm 内置专家知识库（已按本工种与需求自动装配）】\n' +
      selected.map((p) => `▸ ${p.name}:\n` + p.rules.map((r) => `  - ${r}`).join('\n')).join('\n')
    : '';

  return { packs: selected, promptBlock };
}
