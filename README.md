# awesome-harness

整理主流开源 **Agent Harness**（终端 Coding Agent 框架）项目的功能特性与实现方式。

🌐 站点: <https://tsonglew.github.io/awesome-harness>

## 收录项目

| 项目 | 作者/组织 | 语言 | 定位 |
|---|---|---|---|
| [CodePilot](https://github.com/op7418/CodePilot) | op7418 | TypeScript (Electron) | 多模型桌面 agent 客户端 |
| [codex](https://github.com/openai/codex) | OpenAI | Rust + TS | 终端编码 agent，沙箱/审批体系 |
| [deepchat](https://github.com/ThinkInAIXYZ/deepchat) | ThinkInAIXYZ | TypeScript (Electron+Vue) | 桌面 agent 客户端，ACP 集成 |
| [grok-build](https://github.com/xai-org/grok-build) | xAI | Rust | 全屏 TUI 编码 harness |
| [kimi-code](https://github.com/MoonshotAI/kimi-code) | Moonshot AI | TypeScript | 终端编码代理，AI 原生 MCP 配置 |
| [Kun](https://github.com/KunAgent/Kun) | KunAgent | TypeScript | 本地优先 agent 工作台（GUI+TUI） |
| [MiMo-Code](https://github.com/XiaomiMiMo/MiMo-Code) | 小米 | TypeScript | opencode fork，分层记忆/checkpoint |
| [multica](https://github.com/multica-ai/multica) | multica-ai | Go + Next.js | 多 agent 任务编排平台 |
| [opencode](https://github.com/sst/opencode) | SST / Anomaly | Go → TS | Claude Code 开源平替 |
| [pi-mono](https://github.com/earendil-works/pi) | earendil-works (badlogic) | TypeScript | 极简主义编码 agent + SDK |

> 调研于 2026-08，star 数为近似值。

## 本地开发

```bash
# 直接打开
open docs/index.html

# 或起个本地服务
python3 -m http.server -d docs 8000
```

## 部署

静态站点位于 `docs/`，通过 GitHub Pages 发布（Settings → Pages → Source: `main` branch / `docs` folder）。
