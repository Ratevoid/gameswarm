// GameSwarm True From-Scratch Parallel Multi-File Game Generator (src/generator.js)
// Turns ANY free-form creator idea into a brand-new real multi-file project on disk from ZERO:
//   Stage 1: Coordinator plans engine, original DESIGN_BIBLE.md, and clean modular scaffold
//   Stage 2: 3-Worker Parallel Harness (@world-art / @gameplay / @audio-config) builds every module
//            grounded in the 12 Knowledge Packs + syntax & export-contract gates + 1-shot self-repair
//   Stage 3: Auto-builds the project's Living Project Wiki (.gameswarm/wiki/)
import { chatCompletion, resolveLlmConfig } from './llm.js';
import { createWorkspace, inspectWorkspace, writeWorkspaceFile } from './workspace.js';
import { runMultiFileSwarm } from './swarm.js';
import { loadOrBuildWiki } from './wiki.js';

export function inferTemplateFromIdea(idea, hint = 'auto') {
  if (hint && hint !== 'auto' && ['three3d', 'pixel2d', 'godot4'].includes(hint)) return hint;
  const s = String(idea || '').toLowerCase();
  if (/godot|gdscript|\.gd\b/.test(s)) return 'godot4';
  if (/2d|像素|pixel|横版|平台跳跃|弹幕|肉鸽|roguelike|卡牌|贪吃蛇|俄罗斯/.test(s)) return 'pixel2d';
  return 'three3d';
}

function makeProjectSlug(idea, explicitName, templateId) {
  if (explicitName && String(explicitName).trim()) return String(explicitName).trim();
  const clean = String(idea || '')
    .replace(/[《》「」『』"'.,，。！？!?:：]/g, ' ')
    .trim()
    .slice(0, 14)
    .replace(/\s+/g, '-');
  const suffix = Date.now().toString(36).slice(-3);
  return clean ? `${clean}-${suffix}` : `game-${templateId}-${suffix}`;
}

export async function generateProjectFromIdea({ idea, name = '', engineHint = 'auto', onEvent = null, llm = {} } = {}) {
  const cleanIdea = String(idea || '').trim();
  if (!cleanIdea) throw new Error('请输入你想创作的游戏想法');

  const templateId = inferTemplateFromIdea(cleanIdea, engineHint);
  const projName = makeProjectSlug(cleanIdea, name, templateId);

  onEvent?.({ type: 'stage', stage: 'scaffold', detail: `正在规划原创架构并创建多文件工程「${projName}」…`, templateId });
  const ws = createWorkspace({ name: projName, templateId });

  const cfg = resolveLlmConfig(llm);
  if (cfg.ready) {
    try {
      onEvent?.({ type: 'stage', stage: 'blueprint', detail: '制作人正在撰写原创世界观与 DESIGN_BIBLE.md…' });
      const { text } = await chatCompletion(
        cfg,
        {
          messages: [
            {
              role: 'system',
              content: '你是资深独立游戏总监。根据用户的创意，输出一份精炼、原创、可直接指导美术与程序落地的 Markdown 游戏设计圣经（含：# 游戏名称、## 核心玩法循环、## 美术与光影方向、## 核心实体列表）。控制在 350 字以内，不要套用任何老套模板。',
            },
            { role: 'user', content: `游戏创意：「${cleanIdea}」\n目标引擎骨架：${templateId}` },
          ],
          temperature: 0.65,
          max_tokens: 700,
        },
        { timeoutMs: 18000 },
      );
      const bible = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (bible.length > 60) {
        writeWorkspaceFile(ws.dir, 'DESIGN_BIBLE.md', bible + '\n');
      }
    } catch { /* keep clean starter bible on transient timeout */ }
  }

  // Stage 2: 3-Worker True Parallel Multi-File Creation grounded in 12 Knowledge Packs!
  const goal = `从零原创实现以下游戏想法（彻底替换空白骨架为生动可玩的原创画面、角色玩法、配色与音效）：${cleanIdea}`;
  const swarmResult = await runMultiFileSwarm({
    wsDir: ws.dir,
    goal,
    llm,
    onEvent: (ev) => {
      if (ev.type !== 'done') onEvent?.(ev);
    },
  });

  // Stage 3: Auto-build Living Project Wiki from the freshly generated codebase!
  const finalWs = inspectWorkspace(ws.dir);
  const wiki = loadOrBuildWiki(ws.dir, { forceRebuild: true });

  const out = {
    ok: true,
    workspace: finalWs,
    wiki,
    swarm: swarmResult,
  };
  onEvent?.({ type: 'created', result: out });
  return out;
}
