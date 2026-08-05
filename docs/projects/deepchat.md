# 第十章 · deepchat（ThinkInAIXYZ）

> 本地优先的 AI agent 桌面客户端，可运行自有 agent、ACP 编码 agent 与远程 bot 于一体。它把 Agent Client Protocol 做成一等公民：模型选择器里可以直接选一个 ACP 编码 agent 来干活，plan / 工具调用 / 终端输出全部可视化在会话工作区里。

<div class="chap-meta">
<b>仓库</b> github.com/ThinkInAIXYZ/deepchat · <b>作者</b> ThinkInAIXYZ 组织 · <b>语言</b> TypeScript（Electron + Vue 3） · <b>许可证</b> Apache-2.0 · <b>stars</b> ≈ 6.2k（2026-08） · <b>源码分析基线</b> commit 710af0d
</div>

## 10.1 项目概况

deepchat 是桌面聊天客户端赛道里的「协议派」代表。它自身的模型对话能力（数十家提供商）只是底座，真正的招牌是 ACP（Agent Client Protocol）：任何一个实现了 ACP 的编码 agent（如 Claude Code、codex 的 ACP 模式）都可以作为「模型」出现在 deepchat 的模型选择器里。选中它，deepchat 就变成一个编码 agent 的图形化驾驶舱：计划、工具调用、终端输出，全部可视化。Tape 风格的会话记录（结构化、可恢复、可追溯）则让它成为「会话考古」最友好的客户端。

## 10.2 核心功能

- **ACP 一等支持**：ACP 编码 agent 直接进入模型选择器；工作区实时展示 agent 的 plan、工具调用与终端输出。第三方 agent 的每个动作都在 GUI 里可见可控。
- **MCP 完整支持**：Resources / Prompts / Tools 三类能力，StreamableHTTP / SSE / Stdio 三种传输，内置 Node 运行时。开箱即可加载 MCP 工具服务器。
- **Skills 可安装 / 导入 / 导出**：兼容 Claude Code / Codex / Cursor / Windsurf / Copilot 的 skill 格式，生态资产跨工具搬运。
- **Tape 风格会话记录**：会话被记录成结构化的「磁带」，历史可恢复、trace 可预览、步骤可回放。这是它区别于普通聊天客户端的关键设计。
- **远程控制**：Telegram / 飞书 / QQ / Discord / 微信。与 CodePilot 类似的 IM 遥控能力。
- **多窗口多 tab、Artifacts 渲染、内置搜索**：桌面应用的完整配套。

## 10.3 源码解剖

### 目录结构

```
src/main/                     Electron 主进程
  agent/acp/                  ACP 集成（41 个文件：进程管理、会话、内容映射）
  agent/deepchat/             内置 agent 运行时
  mcp/                        MCP 客户端 + in-memory 服务器
  skill/sync/adapters/        12 种技能格式转换适配器
  tape/                       Tape 会话带（domain + sqlite 存储）
  session/                    聊天服务（chatService）
  data/schemaCatalog.ts       全部 SQLite 表结构定义
src/renderer/                 Vue 3 UI
src/shared/                   主/渲染进程共享的契约与事件
```

### 入口与 ACP 集成

入口 `appMain.ts` `startApp()` → `app/mainProcess.ts`，IPC 桥在 `preload/createBridge.ts`。

**ACP 客户端**基于 `@agentclientprotocol/sdk`。进程管理在 `acp/processManager.ts`（cross-spawn，launch spec 支持 npx/uvx），连接建立（acpProcessManager.ts:912）：

```ts
const stream = this.createAgentStream(agent.id, child)
const client = this.createClientProxy()
const connection = new ClientSideConnection(() => client, stream)
```

```mermaid
flowchart TD
    A["模型选择器<br/>acpProvider.ts fetchProviderModels :177<br/>agent → 模型（group: 'ACP'）"] --> B["用户发送消息<br/>chatService → turnCoordinator"]
    B --> C["sessionController.open<br/>acpProvider.ts :380-458"]
    C --> D["connection.prompt<br/>{sessionId, prompt}"]
    D --> E["ClientSideConnection<br/>agent stdio JSON-RPC（ACP 协议）"]
    E --> F["外部编码 agent 子进程<br/>如 Claude Code"]
    F -. "ACP 事件回传" .-> G["acpContentMapper.ts<br/>事件 → LLMCoreStreamEvent"]
    G --> H["text / toolCallStart / toolCallUpdate / plan"]
    H --> I["事件总线 chat.stream.updated"]
    I --> J["渲染层 useMessageWindow<br/>displayMessage.ts plan block :243"]
    J --> K["MessageItemAssistant / MessageBlockToolCall"]
```

**模型选择器里的 ACP**：`src/main/provider/providers/acpProvider.ts` 继承 `BaseLLMProvider`，`fetchProviderModels()`（:177）把每个已启用的 agent 映射成模型：

```ts
const model: MODEL_META = { id: agent.id, name: agent.name, group: 'ACP',
  providerId: this.provider.id, isCustom: true, ... type: ModelType.Chat }
```

选中它之后，prompt 请求走 `sessionController.open` → `session.connection.prompt({sessionId, prompt})`，经 ClientSideConnection 与 agent 子进程用 JSON-RPC 通信（协议本体）。

**工作区可视化**：plan 来自 deepchat 注入的 `update_plan` 工具（`acpContentMapper.ts:351` planTool，`appendDefinitions` 注入），映射成 `PlanStreamEvent` 后由 `displayMessage.ts:243` 渲染为 plan block；工具调用由 `acpContentMapper` 映射为 `toolCallStart/Update` 事件，渲染层有 `MessageBlockToolCall.vue`；终端输出由 `acpTerminalStarted/Output/Exited` 事件（`shared/contracts/events/acp-terminal.events.ts`）经 `AcpTerminalClient.ts` 展示。

### 核心机制源码落点

- **MCP**：`src/main/mcp/serverManager.ts`（服务器生命周期）与 `mcpClient.ts`（客户端）；内置 Node 运行时在 `src/main/lib/runtimeHelper.ts`（单例，从 `app.asar.unpacked/runtime/` 探测 node / uv / rtk 三套运行时，:46-107），McpClient 通过 `processCommandWithArgs` 替换命令解释器；`inMemoryServers/` 里是内置服务器（apple、artifacts、deepResearch、builtinKnowledge、braveSearch 等）。
- **Skills 导入导出**：`agentSkillImportService.ts`（preview → installImportedSkillForAgent）；`sync/formatConverter.ts` + `sync/adapters/` 下 12 个格式适配器：claudeCode、codex、cursor、windsurf、copilot、kiro、antigravity、openCode、goose、kiloCode、copilotUser、agents——各家 skill 格式都能互相转换。
- **Tape**：`tape/domain/entry.ts` 定义条目结构：

```ts
export type DeepChatTapeEntryKind = 'event' | 'anchor' | 'message' | 'tool_call' | 'tool_result'
// 每条含 source_type / source_id / provenance_key / payload_json / meta_json
```

存储 `tape/infrastructure/sqlite/tapeEntryStore.ts`；应用层 `sessionTape.ts`、`viewReplayService.ts`（view manifest 哈希校验、`exportReplaySlice` 回放）、`recallService.ts` / `factService.ts`。

### 会话与状态

SQLite 驱动是 `better-sqlite3-multiple-ciphers`（databaseConnection.ts:3）。表结构（data/schemaCatalog.ts）里值得注意的：`acp_sessions` / `acp_turns`（ACP 会话与轮次）、`deepchat_tape_entries`（tape 条目）、`cron_jobs`（定时任务）、`live_delegations`（遥控中的委派）；还有 `new_sessions`（含 is_draft / active_skills / parent_session_id / orchestration_policy / revision）——会话可继承、可编排。旧版数据由 `legacy_import_status` 负责迁移。

### 端到端代码路径（ACP 会话）

1. `ChatInputBox.vue` → `renderer/api/ChatClient.ts:32` `bridge.invoke(chat.sendMessage)`（订阅 `chat.stream.updated`）
2. `main/session/chatService.ts` `sendMessage` → `session/turn.ts` → `agent/deepchat/runtime/turnCoordinator.ts` → provider 流式接口
3. `acpProvider.ts`（:380-458）`sessionController.open` → `session.connection.prompt({sessionId, prompt})` → ClientSideConnection 经 agent stdio 走 JSON-RPC（ACP）
4. ACP 事件回调 → `acpContentMapper.ts` 映射为 `LLMCoreStreamEvent`（text / toolCallStart / toolCallUpdate / plan）→ 事件总线广播 `chat.stream.updated`
5. 渲染层 `useMessageWindow.ts` → `displayMessage.ts`（plan block :243）→ `MessageItemAssistant.vue` / `MessageBlockToolCall.vue` 渲染

### 关键文件表

| 路径 | 职责 |
|---|---|
| `src/main/appMain.ts` / `app/mainProcess.ts` | Electron 入口与主进程装配 |
| `src/main/agent/acp/runtime/acpProcessManager.ts` | ACP agent 进程 spawn / 生命周期 / 连接封装 |
| `src/main/agent/acp/runtime/acpSessionManager.ts` | ACP 会话复用 / 初始化 |
| `src/main/agent/acp/runtime/acpContentMapper.ts` | ACP 事件 → LLM 流事件（plan / 工具调用）映射 |
| `src/main/provider/providers/acpProvider.ts` | ACP 作为 LLM provider、模型清单、prompt 发送 |
| `src/main/lib/runtimeHelper.ts` | 内置 Node / uv / rtk 运行时探测 |
| `src/main/mcp/serverManager.ts` / `mcpClient.ts` | MCP 服务器生命周期与客户端 |
| `src/main/skill/sync/adapters/` | 12 种技能格式转换适配器 |
| `src/main/tape/domain/entry.ts` | Tape 条目数据模型 |
| `src/main/data/schemaCatalog.ts` | 全部 SQLite 表结构定义 |

## 10.4 它不适合什么

- **纯终端用户**：它是桌面客户端，不打算取代终端。
- **希望「一个 app 内闭环」的用户**：ACP 依赖外部编码 agent 的安装与配置，你仍需先有一个能跑 ACP 的 agent。
- **不需要多协议、多 agent 的用户**：如果你只用一家模型、一个 agent，deepchat 的协议整合能力属于用不上的过剩。
- **对比 CodePilot**：两者同属桌面派，但 deepchat 的路线是协议集成（ACP/MCP/tape），CodePilot 的路线是引擎混搭 + IM 遥控。都做遥控，一个偏开放协议，一个偏工程整合。

## 10.5 快速上手

```bash
# 桌面应用：仓库 Release 下载（macOS / Windows / Linux）
# 首次：配置模型 key（数十家任选）→ 安装 ACP agent（如 Claude Code）
# 在模型选择器里选 ACP agent → 开始 GUI 化的 agent 会话
```

## 10.6 本章小结

deepchat 押注的是协议层：ACP 与 MCP 一旦成为标准，客户端比拼的就是谁能把这些协议呈现得最清晰。源码里最有信息量的是两个映射：acpProvider 把「agent」映射成「模型」（`group: 'ACP'`），acpContentMapper 把「ACP 事件」映射成「UI 流事件」（含注入的 update_plan 工具生成的 plan block）。把第三方 agent 的内心活动搬上 GUI、再用 tape 记录全程，它回答了桌面派的下一个问题：agent 越强大，用户越需要「看得见它」的方式。

<div class="chap-meta">
<b>下一章</b>第十一章 · Kun —— Agent Graph 委派式工作流，GUI + TUI 双端共用运行时
</div>
