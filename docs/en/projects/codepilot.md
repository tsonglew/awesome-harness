# Chapter 9 · CodePilot (op7418)

> A multi-model AI agent desktop client that started as a coding tool and grew into a general-purpose agent client. What sets it apart is the separation of form and engine: the desktop GUI handles interaction, the AI SDK and Claude Code CLI engines take on tasks on demand, and it can be remote-controlled via Telegram / Feishu / QQ / WeChat.

<div class="chap-meta">
<b>Repo</b> github.com/op7418/CodePilot · <b>Author</b> op7418 · <b>Language</b> TypeScript (Electron + Next.js) · <b>License</b> BSL-1.1 (free for individuals; converts to Apache-2.0 in 2029) · <b>Stars</b> ≈ 6.4k (2026-08) · <b>Source analysis baseline</b> commit 979fda5
</div>

## 9.1 Overview

CodePilot is the face of the "desktop school": instead of making the terminal its home, it builds a native desktop app — windows, split panes, graphical sessions — embedding agent power into a GUI workflow. It has two calling cards. The first is remote control: an IM bot hands tasks to the agent on your machine, and you watch progress on your phone or in a group chat. The second is the dual engine: on top of the built-in AI SDK engine, you can optionally hand file edits, terminal commands, and git operations to the Claude Code CLI engine on demand — borrowing the strength of a mature agent to cover its own engine's weaknesses. It is one of the best-known agent desktop clients in the Chinese-speaking community.

## 9.2 Core Features

- **17+ model providers**: Anthropic, OpenRouter, Bedrock, Vertex, GLM, Kimi, Ollama, LiteLLM, and more. In a desktop client, "switching models" becomes a dropdown.
- **MCP support + a skills marketplace**: stdio / SSE / HTTP transports; skills can be installed and shared.
- **Session pause / resume, checkpoint rollback**: a session can be paused (the suspended state is saved) or rolled back to a historical checkpoint. "Broke it while editing"? One click back to before the change. At the source level, rollback is a pure in-memory snapshot (`src/lib/file-checkpoint.ts`, capped at 20 per session, original content saved before each modification) — deliberately not git.
- **Dual-session split view**: two sessions side by side — one edits while the other asks questions.
- **Remote control**: Telegram / Feishu / Discord / QQ / WeChat. Send a task to the bot, the agent works on your machine, and progress streams back into the chat window. This is its most viral differentiator.
- **Dual agent engines** (since v0.48.0): the AI SDK engine handles conversation and reasoning; the Claude Code CLI engine takes over file edits / terminal commands / git operations on demand.
- **Generative UI**, cron scheduled tasks, and usage statistics.

## 9.3 Source-Level Anatomy

### Repo layout

```
electron/main.ts              Electron 主进程入口（约 2800 行）
src/app/                      Next.js App Router：既是 React 渲染层，也是全部后端（src/app/api/**/route.ts）
src/lib/                      服务端核心：db.ts（6249 行）、claude-client.ts（3664 行）、
                              agent-loop.ts、runtime/、bridge/、file-checkpoint.ts
src/hooks/useSSEStream.ts     UI 层的 SSE 事件流解析
```

After packaging, the Next.js standalone build (`resources/standalone/server.js`) is forked by the Electron main process.

### Entry point & the dual-engine architecture

The Electron entry is `electron/main.ts`: `startServer()` (main.ts:918) uses `utilityProcess.fork(serverPath)` to bring up the embedded Next.js standalone service, with `CLAUDE_GUI_DATA_DIR` pointing at `~/.codepilot`. Ports are polled from a fixed range (main.ts:795):

```ts
const STABLE_PORTS = [47823, 47823+1, ...];   // [47823..47830]
async function startServerOnStablePort(): Promise<number> {
  /* 逐个尝试，waitForServer 轮询 /api/health */
}
```

The "dual engine" is, in code, runtime resolution in `runtime/registry.ts`: `src/app/api/chat/route.ts:759` calls `streamClaude()` (claude-client.ts), which dispatches via `resolveRuntime()` (taking the session's `runtime_pin` into account):

| Runtime | Implementation file | Mechanism |
|---|---|---|
| `native` | `runtime/native-runtime.ts` → `agent-loop.ts` | Hand-written while loop over the Vercel AI SDK's `streamText()`, intercepting each step for permissions and persistence |
| `claude-code-sdk` | `runtime/sdk-runtime.ts` → claude-client.ts:934 | `query()` from `@anthropic-ai/claude-agent-sdk`, spawning the system's claude CLI as a child process |
| `codex_runtime` | `src/lib/codex/` | Standalone runtime |

```mermaid
flowchart TD
    A["UI message<br/>MessageInput"] --> B["POST /api/chat<br/>route.ts"]
    B --> C["streamClaude<br/>claude-client.ts"]
    C --> D["resolveRuntime<br/>runtime/registry.ts<br/>dispatches by the session's runtime_pin"]
    D --> E{"runtime?"}
    E -->|"native"| F["agent-loop.ts<br/>hand-written streamText loop<br/>permission + persistence interceptor at each step"]
    E -->|"claude-code-sdk"| G["SDK query()<br/>spawns system claude CLI<br/>events stream back via iterator"]
    E -->|"codex_runtime"| H["src/lib/codex/"]
    F --> I["builtin-tools + mcp-tool-adapter<br/>permission-checker gates"]
    G --> J["tools execute inside the claude CLI child process"]
    I --> K["SSE event stream back to the render layer"]
    J --> K
    H --> K
    K --> L["useSSEStream.ts → MessageList"]
```

When there is no UI consumer (background tasks, cron schedules), the same pipeline runs wrapped by `headless-claude.ts`.

### Where the core mechanisms live in the source

- **Checkpoint rollback**: `file-checkpoint.ts` is a pure in-memory snapshot stack (max 20 per session, original content saved before modifying a file), and `restoreCheckpoint` explicitly avoids `git checkout`; `agent-loop.ts:362` creates a checkpoint at the start of each user turn; the API is at `src/app/api/chat/rewind/route.ts:58`.
- **Pause / resume**: `src/app/api/chat/interrupt/route.ts` fans out to all three runtimes (AbortController for native / interrupting the turn for codex / `conversation.interrupt()` for the SDK); resume maps `chat_sessions.sdk_session_id` to `queryOptions.resume` (claude-client.ts:1859), falling back to a new session when the working directory is lost or resume fails (1830-1843). There is no separate "pause persistence" mechanism — pausing is just interrupt + resume.
- **Remote control**: `src/lib/bridge/`. `bridge-manager.ts:263` starts and stops adapters per the settings; `conversation-engine.ts` calls `streamClaude()` on inbound IM messages and persists the responses back; adapters live in `bridge/adapters/` (telegram / feishu / weixin / qq / discord), with a separate `telegram-bot.ts` module for task notifications.

### Sessions & state

`better-sqlite3` + `PRAGMA journal_mode = WAL` (db.ts:168), database file at `~/.codepilot/codepilot.db`. The schema (db.ts:190-467) covers sessions and messages (`chat_sessions` with `sdk_session_id` and `runtime_pin`; `messages` with `stream_status`), subagent run records (`subagent_runs`, `subagent_run_events`), and channel messages (the `channel_*` family, for bridge dedup and auditing).

### End-to-end code path

```mermaid
sequenceDiagram
    participant UI as MessageInput / useSSEStream
    participant API as /api/chat route.ts
    participant CC as claude-client.ts
    participant RT as runtime/registry.ts
    participant AG as agent-loop.ts (native)
    participant DB as SQLite (WAL)

    UI->>API: fetch POST /api/chat
    API->>API: validate / permission mode / assemble context / persist message
    API->>CC: streamClaude({...}) :759
    CC->>RT: resolveRuntime() (dispatch by runtime_pin)
    RT-->>CC: native | claude-code-sdk | codex
    CC->>AG: runtime.stream() → runAgentLoop
    AG->>AG: assembleTools → streamText loop
    AG->>AG: tool execution (builtin / mcp / permission-checker)
    AG-->>API: SSE event stream (text / tool_use / tool_result / done)
    API->>DB: persist
    API-->>UI: SSE events → render
```

1. UI: `MessageInput` → `src/hooks/useSSEStream.ts` fetches POST `/api/chat`
2. `src/app/api/chat/route.ts`: validation, permission mode, context assembly, persisting the user message
3. Same file, :759 `streamClaude()` → `claude-client.ts` → `resolveRuntime()` → `runtime.stream()`
4a. native: `agent-loop.ts` `runAgentLoop` → `assembleTools` (`agent-tools.ts`) → `streamText` loop → tools executed via `src/lib/builtin-tools/` and `mcp-tool-adapter.ts`, permissions in `permission-checker.ts`
4b. sdk: `streamClaudeSdk` → `query()`, tools execute inside the claude CLI child process, events stream back through the conversation iterator
5. The SSE event stream (text / tool_use / tool_result / status / done) returns to the render layer, the route persists to the DB, `useSSEStream.ts` parses it, MessageList renders

### Key files

| Path | Responsibility |
|---|---|
| `electron/main.ts` | Electron entry: forking the standalone service, stable ports, tray / notifications |
| `src/app/api/chat/route.ts` | Chat API: validation + assembly + calling streamClaude |
| `src/lib/claude-client.ts` | Engine master switch: streamClaude + the SDK `query()` implementation |
| `src/lib/agent-loop.ts` | The native engine (hand-written loop over the AI SDK's streamText) |
| `src/lib/runtime/registry.ts` | Runtime registration / resolution (native / sdk / codex) |
| `src/lib/db.ts` | SQLite (WAL) session database and the full schema |
| `src/lib/file-checkpoint.ts` | Rewind snapshots and rollback |
| `src/lib/bridge/` | Remote control (TG / Feishu / WeChat / QQ / Discord adapters) |
| `src/lib/headless-claude.ts` | streamClaude wrapper for when no SSE consumer exists |
| `src/hooks/useSSEStream.ts` | Frontend SSE event-stream parsing |

## 9.4 What It Is NOT For

- **Pure-terminal workflow users**: it is a desktop app — SSH scenarios and weak terminal environments are simply not in the picture.
- **License-sensitive organizations**: until 2029, BSL-1.1 is not pure open source (it is source-available) — commercial use requires checking the terms.
- **Users who want "strict sandbox + unattended operation"**: its permission control rests on permission-checker and the Claude Code CLI engine's on-demand approvals, not codex-style environment isolation.
- **Deep self-hosting enthusiasts**: in this architecture of desktop shell + local service + IM bridge, the remote-control path runs through third-party IM platforms.

## 9.5 Quick Start

```bash
# 桌面应用：官网/仓库 Release 下载安装包（macOS / Windows / Linux）
# 打开后：配置模型提供商 API key → 新建会话开聊
# 远程遥控：在设置里绑定 Telegram / 飞书 / QQ / Discord bot
```

## 9.6 Takeaways

CodePilot embodies the desktop school's survival logic: don't compete with the terminal school on raw capability — compete on being easier to use, easier to touch, and more ubiquitous. The GUI handles seeing and clicking, the dual engines handle doing, and IM remote control handles the times when you are somewhere else. The most interesting detail in the source is the checkpoint: it deliberately uses an in-memory snapshot stack instead of git, because "back to before the change" is a session-level rollback that does not need to drag git history into it. Together with deepchat, it points at a trend: in 2026, desktop agent clients increasingly look like remote controls for agents, rather than agents themselves.

<div class="chap-meta">
<b>Next chapter</b>Chapter 10 · deepchat — a desktop client + ACP coding agent + tape-style session recording
</div>
