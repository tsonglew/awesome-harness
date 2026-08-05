# Chapter 10 · deepchat (ThinkInAIXYZ)

> A local-first AI agent desktop client that runs your own agents, ACP coding agents, and remote bots all in one place. It makes the Agent Client Protocol a first-class citizen: in the model picker you can directly choose an ACP coding agent to do the work, with plan / tool calls / terminal output all visualized in the session workspace.

<div class="chap-meta">
<b>Repo</b> github.com/ThinkInAIXYZ/deepchat · <b>Author</b> The ThinkInAIXYZ organization · <b>Language</b> TypeScript (Electron + Vue 3) · <b>License</b> Apache-2.0 · <b>Stars</b> ≈ 6.2k (2026-08) · <b>Source analysis baseline</b> commit 710af0d
</div>

## 10.1 Overview

deepchat is the "protocol school" representative in the desktop chat client space. Its own model-chat capability (dozens of providers) is just the foundation; the real headline is ACP (Agent Client Protocol): any coding agent that implements ACP (such as Claude Code, or codex in ACP mode) can appear in deepchat's model picker as a "model". Select one and deepchat becomes a graphical cockpit for a coding agent — plan, tool calls, terminal output, all visualized. Tape-style session recording (structured, resumable, traceable) makes it the friendliest client for "session archaeology".

## 10.2 Core Features

- **First-class ACP support**: ACP coding agents go straight into the model picker; the workspace shows the agent's plan, tool calls, and terminal output in real time. Every action of a third-party agent is visible and controllable in the GUI.
- **Full MCP support**: all three capability kinds — Resources / Prompts / Tools — over the three transports StreamableHTTP / SSE / Stdio, with a built-in Node runtime. MCP tool servers load out of the box.
- **Installable / importable / exportable skills**: compatible with the skill formats of Claude Code / Codex / Cursor / Windsurf / Copilot, so ecosystem assets move across tools.
- **Tape-style session recording**: sessions are recorded as structured "tapes" — history is resumable, traces are previewable, steps are replayable. This is the key design that sets it apart from ordinary chat clients.
- **Remote control**: Telegram / Feishu / QQ / Discord / WeChat — IM remote-control capability similar to CodePilot's.
- **Multiple windows and tabs, Artifacts rendering, built-in search**: the full desktop-app package.

## 10.3 Source-Level Anatomy

### Repo layout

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

### Entry point & ACP integration

The entry point is `appMain.ts` `startApp()` → `app/mainProcess.ts`; the IPC bridge is in `preload/createBridge.ts`.

**The ACP client** is built on `@agentclientprotocol/sdk`. Process management lives in `acp/processManager.ts` (cross-spawn; launch specs support npx/uvx), and the connection is established at (acpProcessManager.ts:912):

```ts
const stream = this.createAgentStream(agent.id, child)
const client = this.createClientProxy()
const connection = new ClientSideConnection(() => client, stream)
```

```mermaid
flowchart TD
    A["Model picker<br/>acpProvider.ts fetchProviderModels :177<br/>agent → model (group: 'ACP')"] --> B["User sends a message<br/>chatService → turnCoordinator"]
    B --> C["sessionController.open<br/>acpProvider.ts :380-458"]
    C --> D["connection.prompt<br/>{sessionId, prompt}"]
    D --> E["ClientSideConnection<br/>agent stdio JSON-RPC (the ACP protocol)"]
    E --> F["external coding agent subprocess<br/>e.g. Claude Code"]
    F -. "ACP events flow back" .-> G["acpContentMapper.ts<br/>events → LLMCoreStreamEvent"]
    G --> H["text / toolCallStart / toolCallUpdate / plan"]
    H --> I["event bus chat.stream.updated"]
    I --> J["render layer useMessageWindow<br/>displayMessage.ts plan block :243"]
    J --> K["MessageItemAssistant / MessageBlockToolCall"]
```

**ACP in the model picker**: `src/main/provider/providers/acpProvider.ts` extends `BaseLLMProvider`; `fetchProviderModels()` (:177) maps every enabled agent to a model:

```ts
const model: MODEL_META = { id: agent.id, name: agent.name, group: 'ACP',
  providerId: this.provider.id, isCustom: true, ... type: ModelType.Chat }
```

Once selected, prompt requests go through `sessionController.open` → `session.connection.prompt({sessionId, prompt})`, communicating with the agent subprocess over JSON-RPC via ClientSideConnection (the protocol itself).

**Workspace visualization**: the plan comes from an `update_plan` tool injected by deepchat (`acpContentMapper.ts:351` planTool, injected via `appendDefinitions`); it is mapped to a `PlanStreamEvent` and rendered as a plan block by `displayMessage.ts:243`. Tool calls are mapped by acpContentMapper into `toolCallStart/Update` events, rendered by `MessageBlockToolCall.vue` in the render layer. Terminal output is surfaced through `acpTerminalStarted/Output/Exited` events (`shared/contracts/events/acp-terminal.events.ts`) via `AcpTerminalClient.ts`.

### Where the core mechanisms live in the source

- **MCP**: `src/main/mcp/serverManager.ts` (server lifecycle) and `mcpClient.ts` (client); the built-in Node runtime is in `src/main/lib/runtimeHelper.ts` (a singleton that probes for three runtimes — node / uv / rtk — from `app.asar.unpacked/runtime/`, :46-107), and McpClient swaps the command interpreter via `processCommandWithArgs`; `inMemoryServers/` holds the built-in servers (apple, artifacts, deepResearch, builtinKnowledge, braveSearch, and more).
- **Skill import/export**: `agentSkillImportService.ts` (preview → installImportedSkillForAgent); `sync/formatConverter.ts` plus 12 format adapters under `sync/adapters/`: claudeCode, codex, cursor, windsurf, copilot, kiro, antigravity, openCode, goose, kiloCode, copilotUser, agents — every vendor's skill format converts to every other.
- **Tape**: `tape/domain/entry.ts` defines the entry structure:

```ts
export type DeepChatTapeEntryKind = 'event' | 'anchor' | 'message' | 'tool_call' | 'tool_result'
// 每条含 source_type / source_id / provenance_key / payload_json / meta_json
```

Storage is `tape/infrastructure/sqlite/tapeEntryStore.ts`; the application layer has `sessionTape.ts`, `viewReplayService.ts` (view manifest hash verification, `exportReplaySlice` replay), and `recallService.ts` / `factService.ts`.

### Sessions & state

The SQLite driver is `better-sqlite3-multiple-ciphers` (databaseConnection.ts:3). Notable tables in the schema (data/schemaCatalog.ts): `acp_sessions` / `acp_turns` (ACP sessions and turns), `deepchat_tape_entries` (tape entries), `cron_jobs` (scheduled tasks), `live_delegations` (delegations during remote control); plus `new_sessions` (with is_draft / active_skills / parent_session_id / orchestration_policy / revision) — sessions can be inherited and orchestrated. Legacy data is migrated via `legacy_import_status`.

### End-to-end code path (an ACP session)

1. `ChatInputBox.vue` → `renderer/api/ChatClient.ts:32` `bridge.invoke(chat.sendMessage)` (subscribing to `chat.stream.updated`)
2. `main/session/chatService.ts` `sendMessage` → `session/turn.ts` → `agent/deepchat/runtime/turnCoordinator.ts` → the provider's streaming interface
3. `acpProvider.ts` (:380-458) `sessionController.open` → `session.connection.prompt({sessionId, prompt})` → ClientSideConnection over the agent's stdio using JSON-RPC (ACP)
4. ACP event callbacks → `acpContentMapper.ts` maps them to `LLMCoreStreamEvent` (text / toolCallStart / toolCallUpdate / plan) → the event bus broadcasts `chat.stream.updated`
5. Render layer `useMessageWindow.ts` → `displayMessage.ts` (plan block :243) → rendered by `MessageItemAssistant.vue` / `MessageBlockToolCall.vue`

### Key files

| Path | Responsibility |
|---|---|
| `src/main/appMain.ts` / `app/mainProcess.ts` | Electron entry and main-process assembly |
| `src/main/agent/acp/runtime/acpProcessManager.ts` | ACP agent process spawn / lifecycle / connection wrapping |
| `src/main/agent/acp/runtime/acpSessionManager.ts` | ACP session reuse / initialization |
| `src/main/agent/acp/runtime/acpContentMapper.ts` | Mapping ACP events → LLM stream events (plan / tool calls) |
| `src/main/provider/providers/acpProvider.ts` | ACP as an LLM provider: model listing, prompt sending |
| `src/main/lib/runtimeHelper.ts` | Built-in Node / uv / rtk runtime probing |
| `src/main/mcp/serverManager.ts` / `mcpClient.ts` | MCP server lifecycle and client |
| `src/main/skill/sync/adapters/` | 12 skill-format conversion adapters |
| `src/main/tape/domain/entry.ts` | The Tape entry data model |
| `src/main/data/schemaCatalog.ts` | All SQLite table definitions |

## 10.4 What It Is NOT For

- **Pure-terminal users**: it is a desktop client with no intention of replacing the terminal.
- **Users who want "everything closed inside one app"**: ACP depends on an external coding agent being installed and configured — you still need an agent that can run ACP first.
- **Users who don't need multiple protocols or multiple agents**: if you use one model and one agent, deepchat's protocol integration is unused surplus.
- **Compared with CodePilot**: both belong to the desktop school, but deepchat's path is protocol integration (ACP/MCP/tape) while CodePilot's is engine mixing + IM remote control. Both do remote control; one leans toward open protocols, the other toward engineering integration.

## 10.5 Quick Start

```bash
# 桌面应用：仓库 Release 下载（macOS / Windows / Linux）
# 首次：配置模型 key（数十家任选）→ 安装 ACP agent（如 Claude Code）
# 在模型选择器里选 ACP agent → 开始 GUI 化的 agent 会话
```

## 10.6 Takeaways

deepchat is betting on the protocol layer: once ACP and MCP become standards, the client race becomes about who presents these protocols most clearly. The two most information-dense things in the source are two mappings: acpProvider maps "agent" → "model" (`group: 'ACP'`), and acpContentMapper maps "ACP events" → "UI stream events" (including the plan block produced by the injected update_plan tool). By putting a third-party agent's inner life onto the GUI and recording the whole run on tape, it answers the desktop school's next question: the more powerful agents get, the more users need a way to see them.

<div class="chap-meta">
<b>Next chapter</b>Chapter 11 · Kun — Agent Graph delegation-style workflows, with a runtime shared by both GUI and TUI
</div>
