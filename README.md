# awesome-harness

📖 **Agent Harness 全景** —— 十家开源 Agent Harness 的功能与实现方式研究，以「书」的形式组织。

像读一本书一样理解终端编码代理：从「什么是 Agent Harness」到逐家**源码级**解剖 codex、grok-build、opencode、kimi-code、MiMo-Code、pi、CodePilot、deepchat、Kun、multica，再到横向对比与选型指南。

🌐 站点: <https://tsonglew.github.io/awesome-harness>

## 收录项目

| 项目 | 作者/组织 | 语言 | 定位 |
|---|---|---|---|
| [codex](https://github.com/openai/codex) | OpenAI | Rust + TS | 终端编码 agent，沙箱/三级审批 |
| [grok-build](https://github.com/xai-org/grok-build) | xAI | Rust | 全屏 TUI harness，Claude Code 生态兼容 |
| [opencode](https://github.com/sst/opencode) | SST / Anomaly | TS（Go→TS 已完成） | Claude Code 开源平替，client/server |
| [kimi-code](https://github.com/MoonshotAI/kimi-code) | Moonshot AI | TypeScript | 视频输入 + AI 原生 MCP 配置 |
| [MiMo-Code](https://github.com/XiaomiMiMo/MiMo-Code) | 小米 | TypeScript | opencode 深度 fork，KV-cache checkpoint |
| [pi](https://github.com/earendil-works/pi)（原 pi-mono） | badlogic | TypeScript | 4 工具极简主义 + agent SDK |
| [CodePilot](https://github.com/op7418/CodePilot) | op7418 | TypeScript (Electron) | 桌面客户端 + IM 远程遥控 |
| [deepchat](https://github.com/ThinkInAIXYZ/deepchat) | ThinkInAIXYZ | TypeScript (Electron+Vue) | ACP 协议整合桌面客户端 |
| [Kun](https://github.com/KunAgent/Kun) | KunAgent | TypeScript | Agent Graph 委派工作流，GUI+TUI |
| [multica](https://github.com/multica-ai/multica) | multica-ai | Go + Next.js | agent 编排平台（类 Jira） |

## 内容结构

| 篇 | 章 | 内容 |
|---|---|---|
| 前言 | — | 缘起、范围、勘误 |
| 第一篇 · 总论 | 第 1–2 章 | 什么是 Agent Harness / 解剖一个 Harness |
| 第二篇 · 终端原生派 | 第 3–8 章 | codex、grok-build、opencode、kimi-code、MiMo-Code、pi |
| 第三篇 · 桌面与工作台派 | 第 9–11 章 | CodePilot、deepchat、Kun |
| 第四篇 · 编排平台派 | 第 12 章 | multica |
| 第五篇 · 横向对比 | 第 13–14 章 | 特性矩阵 / 选型指南 |
| 附录 | — | 术语表 |

## 每章的解剖深度

每章统一模板，含真实代码与流程图：

1. **一句话定义** —— 章首引言块
2. **项目概况** —— 血缘关系（fork/前身）、许可证、stars
3. **核心功能** —— 含源码落点
4. **源码解剖** —— 目录结构、入口与 Agent 循环（真实代码片段 + file:line）、工具系统、权限/沙箱、会话与状态、独特机制、**关键文件表**
5. **端到端代码路径** —— 每一步标注 `file:function`，配 **Mermaid 流程图**（全书 21 张：循环、架构、时序、状态机）
6. **它不适合什么 / 快速上手 / 本章小结**

所有源码分析均标注 **commit 基线**（调研于 2026-08）：

| 项目 | 分析基线 |
|---|---|
| codex | `1fe6be9` |
| grok-build | `ed6d543` |
| opencode | `2f17fc9` |
| kimi-code | `e357028` |
| MiMo-Code | `bf2d300` |
| pi | `588915e` |
| CodePilot | `979fda5` |
| deepchat | `710af0d` |
| Kun | `9db7d4f` |
| multica | `c6c3be5` |

另有 [llms.txt](https://tsonglew.github.io/awesome-harness/llms.txt) 提供给 AI 的文档索引。

## 多语言

- **简体中文（默认）**：根路径 `/`，全部既有 URL 不变
- **English**：`/en/`，全书 16 页完整翻译
- 右上角语言切换器可在两种语言间切换；导航、侧边栏、搜索、页脚均按语言本地化

## 本地开发

```bash
pnpm install          # 安装依赖（Node ≥ 18；含 mermaid）
pnpm docs:dev         # 本地预览 http://localhost:5173/awesome-harness/
pnpm docs:build       # 构建到 docs/.vitepress/dist
pnpm docs:preview     # 预览构建产物
```

内容在 `docs/` 下，每章一个 markdown 文件（详见 `docs/.vitepress/config.mjs` 的侧边栏结构）。

### Mermaid 流程图

- 在 markdown 里用 ` ```mermaid ` 围栏写图，主题渲染器（`docs/.vitepress/theme/index.js`）会在浏览器端把 `div.language-mermaid` 替换为 SVG（深色主题，配色与站点一致）
- 渲染是异步的（动态 import），改图后 `pnpm docs:build` + 本地 `pnpm docs:preview` 自查，或用无头浏览器确认 `.mermaid-wrap svg` 数量

## 部署

推送 `main` 即触发 GitHub Actions（`.github/workflows/deploy.yml`）构建并发布到 GitHub Pages（Actions 构建方式）。首次部署需在仓库 Settings → Pages 确认 Source 为 **GitHub Actions**。
