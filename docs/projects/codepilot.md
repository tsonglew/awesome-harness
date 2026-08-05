# 第九章 · CodePilot（op7418）

> 多模型 AI agent 桌面客户端——以编码工具起步，扩展为通用 agent 客户端。它的独特之处在于**形态与引擎的分离**：桌面 GUI 管交互，AI SDK 与 Claude Code CLI 两个引擎按需分管任务，还能被 Telegram / 飞书 / QQ / 微信遥控。

<div class="chap-meta">
<b>仓库</b> github.com/op7418/CodePilot · <b>作者</b> op7418 · <b>语言</b> TypeScript（Electron + Next.js） · <b>许可证</b> BSL-1.1（个人免费，2029 转 Apache-2.0） · <b>stars</b> ≈ 6.4k（2026-08）
</div>

## 9.1 项目概况

CodePilot 是「桌面派」的代表：它不把终端当主场，而是做一个原生桌面应用——窗口、分屏、图形化会话，把 agent 能力嵌入 GUI 工作流。它有两张王牌：一是**远程遥控**（IM 机器人把任务派给本机的 agent，人在手机/群里收进度），二是**双引擎**（内置 AI SDK 引擎之外，可选把文件编辑、终端命令、git 操作**按需交给 Claude Code CLI 引擎**执行——用成熟 agent 的力，补自己引擎的短）。它是中文社区里知名度最高的 agent 桌面客户端之一。

## 9.2 核心功能

- **17+ 模型提供商**：Anthropic、OpenRouter、Bedrock、Vertex、GLM、Kimi、Ollama、LiteLLM 等——桌面客户端把「换模型」做成了下拉菜单。
- **MCP 支持 + skills 市场**：stdio / SSE / HTTP 传输；skills 可安装、可分享。
- **会话暂停 / 恢复、checkpoint 回滚**：一条会话可以暂停（挂起状态保存），也可以回滚到历史 checkpoint——「改坏了」一键回到改之前。
- **双会话分屏**：两个会话并排对照——一个在改，一个在问。
- **远程遥控**：Telegram / 飞书 / Discord / QQ / 微信——把任务发给机器人，agent 在本机干活，进度推回聊天窗口。这是它最出圈的差异化能力。
- **双 agent 引擎**（v0.48.0 起）：AI SDK 引擎处理对话与推理；Claude Code CLI 引擎按需接管文件编辑 / 终端命令 / git 操作。
- **生成式 UI**、cron 定时任务调度、用量统计。

## 9.3 实现方式解剖

- **技术栈**：Electron + Next.js + TypeScript。Electron 内嵌一个本地 Next.js standalone 服务（127.0.0.1 随机端口）作为「后端」，UI 层以 Web 技术渲染——典型的桌面壳 + Web 内核方案。
- **会话存储**：SQLite WAL（`~/.codepilot/codepilot.db`）——checkpoint 回滚、会话恢复的数据底座。
- **引擎分工**：对话与推理走自己的 AI SDK 引擎（多提供商）；**需要动文件/跑命令/git 的操作按需委托给 Claude Code CLI**——「自己会聊，动手找帮手」的务实混搭。
- **远程桥**：IM 机器人（Telegram 等）通过 Bot API 与本地客户端通信，把「远程派单」翻译成本地 agent 任务——人在群里，agent 在电脑前。
- **许可证**：BSL-1.1——个人与小型使用免费，2029 年自动转 Apache-2.0（source-available 的时间表化开放）。

## 9.4 端到端工作流

```
打开 CodePilot（桌面 GUI）→ 选模型（Anthropic / Kimi / Ollama…）
  → 新会话：让 agent 调研 + 出方案（AI SDK 引擎）
  → 批准动手：文件编辑 / 终端命令交给 Claude Code CLI 引擎执行
  → 出岔子：checkpoint 回滚 → 换思路重来
下班路上：手机上给 Telegram bot 发「把我 PR 里的测试跑一下」
  → 家里的电脑（CodePilot 常驻）收到任务 → 执行 → 结果推回手机
```

## 9.5 它不适合什么

- **纯终端工作流用户**：它是桌面应用，SSH 场景、弱终端环境无从谈起。
- **对许可证敏感的组织**：BSL-1.1 在 2029 年前不是纯开源（source-available），商用需核对条款。
- **想要「严格沙箱 + 无人值守」的用户**：它的权限控制依赖 Claude Code CLI 引擎的按需审批，不是 codex 式的环境隔离。
- **深度自托管偏好者**：桌面壳 + 本地服务 + IM 桥的架构里，遥控链路经过第三方 IM 平台。

## 9.6 快速上手

```bash
# 桌面应用：官网/仓库 Release 下载安装包（macOS / Windows / Linux）
# 打开后：配置模型提供商 API key → 新建会话开聊
# 远程遥控：在设置里绑定 Telegram / 飞书 / QQ / Discord bot
```

## 9.7 本章小结

CodePilot 展示了桌面派的生存逻辑：**不跟终端派比谁更能打，比谁更好用、更好摸、更无处不在**。GUI 解决「看与点」，双引擎解决「动手能力」，IM 遥控解决「人在别处」。它的 checkpoint 回滚与双引擎混搭，也提示了一个趋势——2026 年的桌面 agent 客户端越来越像「agent 的遥控器」，而不是「agent 本身」。

<div class="chap-meta">
<b>下一章</b>第十章 · deepchat —— 桌面客户端 + ACP 编码 agent + tape 式会话记录
</div>
