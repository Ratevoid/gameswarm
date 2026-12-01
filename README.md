<div align="center">

# GameSwarm

**模型无关的多工种并行游戏研发 Harness · 活的项目 Wiki · 跨引擎连接器工作台**

*Model-Agnostic Parallel Game Engineering Harness, Living Project Wiki & Multi-Engine Studio (MIT)*

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-339933.svg)](package.json)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-blue.svg)](package.json)
[![MCP 6 Tools](https://img.shields.io/badge/MCP-6%20Tools-a78bfa.svg)](bin/gameswarm_mcp.mjs)

<img src="docs/assets/01-launchpad.png" alt="GameSwarm Launchpad Home" width="100%" />

</div>

---

## 为什么做 GameSwarm？

现有 AI 游戏制作工具普遍存在三大痛点：**① 单线程串行改代码（一次小改动动辄等待 5~12 分钟）**、**② 长会话失忆与架构漂移（改到第 6 轮把前 2 轮的美术与玩法破坏掉）**、**③ 缺少跨引擎落地能力与代码门禁**。

**GameSwarm** 是一个完全独立、零第三方依赖、MIT 开源的**游戏研发通用 Agent Harness**：
- **零强绑预设示例**：开屏即极简 Launchpad 主页，一句话从零并行生成全新多文件游戏，或直接粘贴任意本地工程目录（Three.js / Web 2D / Godot 4 / Unity / UE5）接管并自动生成知识库。
- **接入任意模型即用**：兼容任意 OpenAI 接口（BYOK / ModelScope API-Inference / Ollama / **NVIDIA DGX Spark 本地 vLLM 并发推理**），并自带一键连通性测速。

---

## 核心界面与实测能力

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/02-from-scratch-3d.png" alt="From-Scratch 3D Generation" width="100%" />
      <p align="center"><b>一句话从零并行生成多文件原创 3D 游戏</b><br/>3 工种并行落盘 + 语法/契约门禁 + 0 报错直接可玩</p>
    </td>
    <td width="50%">
      <img src="docs/assets/03-living-wiki.png" alt="Living Project Wiki" width="100%" />
      <p align="center"><b>活的项目 Wiki（Living Project Wiki）</b><br/>锁定防失忆约束 · 实体图鉴 · SVG 架构图谱 · 零 Token 滑块</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/assets/04-connectors-knowledge.png" alt="6 Connectors and 12 Knowledge Packs" width="100%" />
      <p align="center"><b>6 大多引擎/DCC 实时连接器（Unity / Blender / Godot 4 / Tripo3D / UE5 / MCP）+ 12 大内置实战游戏开发知识库</b></p>
    </td>
  </tr>
</table>

---

## 与传统单 Agent 工具的架构对比

| 核心维度 | 传统单 Agent 工作室（如 OhMyGame） | **GameSwarm Harness** |
| --- | --- | --- |
| **执行架构** | 单线程串行改写（5~12 分钟等待） | **3 工种真并发文件所有权切片**（`@world-art` / `@gameplay` / `@audio-config` via `Promise.all`，实测 **2.3x–2.8x** 墙钟加速） |
| **长周期记忆** | 静态设计文档，多轮后失忆跑偏 | **Living Project Wiki**（`.gameswarm/wiki/*.md`）：6 页双向链接知识库，每轮强注入锁定约束与决策史，改动后自动演进版本号 |
| **可靠性门禁** | 直接覆写磁盘，容易改坏 | **Fail-Closed 双重门禁**（`node --check` / Godot 4 静态校验 + 跨文件 `export` 导出契约保护）+ **失败自动 1-Shot 自愈修复** |
| **零 Token 调优与回滚** | 改参数也要花模型等待 | Wiki 内置**零 Token 实时滑块** 20ms 热重载 + **视觉画布时光机**（自动留存改造前后实机截图，一键原子回滚） |
| **实战游戏知识** | 通用编码提示词 | **内置 12 大实战游戏开发知识库**（PBR 光影、打击感、3D 零穿模、二次元卡通渲染、角色挂点、混音、像素堆叠、AI NPC、性能优化、Godot 4 / Unity URP / Tripo+Blender），按工种自动路由注入且支持团队沉淀新铁律 |
| **多引擎与 DCC 互通** | 单一生态 | **6 大实时连接器**：自动探测本机环境并一键写入 Unity C# EditorWindow、Blender 归一化 GLB 管线、Godot 4 EditorPlugin、Tripo3D 管线、UE5 Python 导入桥与 **6 工具标准 MCP Server** |

---

## 10 秒本地启动（零 `npm install`）

仅需 **Node.js >= 20**（Three.js ESM 已离线内置于 `vendor/three/three.module.js`，无需外网 CDN）：

```bash
# 1. 启动 GameSwarm 工作台（默认 http://127.0.0.1:5200）
npm start

# 2. 运行全部 11 项自动化测试（含从零生成器、双门禁、Living Wiki、12 知识库、6 连接器、PKZIP、6 工具 MCP）
npm test
```

---

## 魔搭创空间 & NVIDIA DGX Spark 部署

- **ModelScope Studio 魔搭创空间**：仓库根目录已内置 [app.py](app.py)，上传即可自动在 `PORT=7860` 启动完整工作台；支持配置环境变量 `MODELSCOPE_API_KEY` 或在页面内自带密钥（BYOK）。
- **NVIDIA DGX Spark 本地高并发推理**：点击界面「接入模型 / DGX Spark」一键选择 **`NVIDIA DGX Spark (本地 vLLM)`**（`http://127.0.0.1:8000/v1`），充分释放 3 工种真并发吞吐，告别云端限流与长等待。

---

## CLI 与外部 Agent MCP 接入（Claude Code / Codex / Cursor）

```bash
# CLI：直接对任意本地游戏仓库执行 3 工种并发演进
node bin/gameswarm.mjs --dir /path/to/your-game "升级天空光影、角色冲刺粒子与五声音阶音效"
```

在 Claude Code / Codex / Cursor / Qoder 中添加以下 MCP 配置即可调用全部 6 个工具（`gameswarm_create_project`、`gameswarm_parallel_edit`、`gameswarm_rollback`、`gameswarm_inspect`、`gameswarm_wiki`、`gameswarm_knowledge`）：

```json
{
  "mcpServers": {
    "gameswarm": {
      "command": "node",
      "args": ["bin/gameswarm_mcp.mjs"]
    }
  }
}
```

## License

[MIT](LICENSE)
