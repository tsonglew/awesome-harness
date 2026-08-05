# 第十章 · deepchat（ThinkInAIXYZ）

> 本地优先的 AI agent 桌面客户端——可运行自有 agent、ACP 编码 agent 与远程 bot 于一体。它把「Agent Client Protocol」做成一等公民：模型选择器里可以直接选一个 ACP 编码 agent 来干活，plan / 工具调用 / 终端输出全部可视化在会话工作区里。

<div class="chap-meta">
<b>仓库</b> github.com/ThinkInAIXYZ/deepchat · <b>作者</b> ThinkInAIXYZ 组织 · <b>语言</b> TypeScript（Electron + Vue 3） · <b>许可证</b> Apache-2.0 · <b>stars</b> ≈ 6.2k（2026-08）
</div>

## 10.1 项目概况

deepchat 是桌面聊天客户端赛道里的「协议派」代表。它自身的模型对话能力（数十家提供商）只是底座，真正的招牌是 **ACP（Agent Client Protocol）**：任何一个实现了 ACP 的编码 agent（如 Claude Code、codex 的 ACP 模式）都可以作为「模型」出现在 deepchat 的模型选择器里——选中它，deepchat 就变成一个**编码 agent 的图形化驾驶舱**：计划、工具调用、终端输出，全部可视化。Tape 风格的会话记录（结构化、可恢复、可追溯）则让它成为「会话考古学」最友好的客户端。

## 10.2 核心功能

- **ACP 一等支持**：ACP 编码 agent 直接进入模型选择器；工作区实时展示 agent 的 plan、工具调用与终端输出——第三方 agent 的每个动作都在 GUI 里可见可控。
- **MCP 完整支持**：Resources / Prompts / Tools 三类能力，StreamableHTTP / SSE / Stdio 三种传输，内置 Node 运行时——开箱即可加载 MCP 工具服务器。
- **Skills 可安装 / 导入 / 导出**：兼容 Claude Code / Codex / Cursor / Windsurf / Copilot 的 skill 格式——生态资产跨工具搬运。
- **Tape 风格会话记录**：会话被记录成结构化的「磁带」——历史可恢复、trace 可预览、步骤可回放；这是它区别于普通聊天客户端的关键设计。
- **远程控制**：Telegram / 飞书 / QQ / Discord / 微信——与 CodePilot 类似的 IM 遥控能力。
- **多窗口多 tab、Artifacts 渲染、内置搜索**：桌面应用的完整配套。

## 10.3 实现方式解剖

- **技术栈**：Electron + Vue 3 + Electron-Vite + TypeScript（pnpm workspace、oxlint）——Vue 生态的桌面客户端样板。
- **架构思想**：客户端本身不实现「完整 harness 循环」，而是**同时扮演三种角色**——自有 agent（自己跑循环）、ACP 客户端（驱动第三方 harness）、bot 宿主（挂远程控制）。深度协议集成是它的技术重心。
- **会话模型**：Tape 式记录（借鉴 Tape.systems 的会话数据模型）——会话不是「一串消息」，而是可恢复、可追溯、可回放的结构化执行记录。
- **模型支持**：DeepSeek / OpenAI / Anthropic / Gemini / Kimi / Grok / Ollama / GLM / MiniMax / OpenRouter / Azure / Bedrock / Vertex / GitHub Models 等数十家，兼容 OpenAI / Gemini / Anthropic 三种 API 方言。

## 10.4 端到端工作流

```
打开 deepchat → 模型选择器：选「Claude Code（ACP）」
  → 工作区出现 agent 面板：plan 区 + 工具调用流 + 终端输出区
你：修一下这个 repo 的 flaky test
  → 底层 ACP agent 开始干活：每一步 plan / 工具调用 / 输出实时上屏
  → 想干预：在 GUI 里直接停、改提示、回滚到某个 tape 节点
会话结束 → tape 存档：下次一键恢复，或回放 trace 复盘
手机上：通过 Telegram bot 问「任务进展如何」→ 得到 agent 实时状态
```

## 10.5 它不适合什么

- **纯终端用户**：它是桌面客户端，不打算取代终端。
- **希望「一个 app 内闭环」的用户**：ACP 依赖外部编码 agent 的安装与配置——你仍需先有一个能跑 ACP 的 agent。
- **不需要多协议、多 agent 的用户**：如果你只用一家模型、一个 agent，deepchat 的协议整合能力属于「用不上」的过剩。
- **对比 CodePilot**：两者同属桌面派，但 deepchat 的路线是「协议集成」（ACP/MCP/tape），而 CodePilot 的路线是「引擎混搭 + IM 遥控」——都做遥控，一个偏开放协议，一个偏工程整合。

## 10.6 快速上手

```bash
# 桌面应用：仓库 Release 下载（macOS / Windows / Linux）
# 首次：配置模型 key（数十家任选）→ 安装 ACP agent（如 Claude Code）
# 在模型选择器里选 ACP agent → 开始 GUI 化的 agent 会话
```

## 10.7 本章小结

deepchat 押注的是「协议层」：**ACP 与 MCP 一旦成为标准，客户端比拼的就是谁能把这些协议呈现得最清晰**。把第三方 agent 的内心活动（plan、工具调用、终端输出）搬上 GUI、再用 tape 记录全程——它回答了桌面派的下一个问题：agent 越强大，用户越需要「看得见它」的方式。

<div class="chap-meta">
<b>下一章</b>第十一章 · Kun —— Agent Graph 委派式工作流，GUI + TUI 双端共用运行时
</div>
