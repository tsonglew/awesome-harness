# Chapter 5 · opencode (SST)

> An open-source terminal AI coding agent, a vendor-neutral Claude Code alternative. Its killer feature is the client/server architecture: one local server handles the AI, files, and state, and the TUI, desktop app, browser, and IDEs can all connect to it.

<div class="chap-meta">
<b>Repo</b> github.com/sst/opencode (now under anomalyco/opencode) · <b>Author</b> SST / Anomaly team (originally opencode-ai) · <b>Language</b> TypeScript (Go→TS migration complete) · <b>License</b> MIT · <b>stars</b> ≈ 190k (2026-08) · <b>Source analysis baseline</b> commit 2f17fc9
</div>

## 5.1 Overview

opencode is the fastest runner in the open-source wave of "Claude Code alternatives that refuse single-vendor lock-in," and the most-starred project in this book. It began as a Go terminal agent and grew into a family of one runtime plus multiple frontends: a TUI, a desktop app (beta), a web UI, and IDE clients over the ACP protocol. Underpinning all those frontends is the client/server architecture it insisted on from day one.

## 5.2 Core features

- **Client/server architecture**: the local server owns model calls, file operations, and state management; multiple clients (TUI, desktop, web, IDE) can attach to the same server at once. This is the fundamental dividing line between it and "single-process CLI" harnesses.
- **Terminal TUI + desktop app (beta)**: macOS / Windows / Linux; the TUI uses vim-style keybindings, the desktop app targets GUI users.
- **Built-in build / plan dual agents**: switch with Tab; plan mode is read-only, running bash requires separate authorization; a `@general` subagent handles generic tasks.
- **MCP as a first-class citizen**: three transports (stdio / SSE / Streamable HTTP), OAuth authentication, allow / deny permission controls; the config schema is compatible with Claude Code's `mcpServers`, so migration is zero-change.
- **SQLite session persistence**: resume / retry / revert (roll back to a historical session point) plus export / import. Sessions are portable assets.
- **LSP integration**: 40+ languages of smart sensing — go-to-definition and symbol search go through a language server instead of plain text.
- **Headless mode**: `opencode run` executes without a UI, for CI / scripts.
- **75+ model providers**: Anthropic, OpenAI, Google, Bedrock, plus local models such as Ollama / LM Studio / vLLM, all compatible through the openai-compatible protocol.

## 5.3 Source-level anatomy

### Repo layout (Go→TS migration complete — zero Go files in the repo)

```
packages/opencode/            新引擎：server/session/tool/permission/agent 全部在此
packages/core/                SQLite 数据库 + V1 session
packages/server/              旧 server，现被新 server 当中间件库引用（cors/location/pty）
packages/llm/                 provider 包装
packages/sdk/                 openapi 生成的客户端
packages/tui/、packages/app/、packages/web/、packages/cli/   界面与命令壳
```

### Entry point & agent loop

CLI entry point `packages/cli/src/index.ts:1`; the TUI goes through `packages/opencode/src/cli/cmd/tui.ts` → worker.ts. The loop lives in `packages/opencode/src/session/prompt.ts:1081`:

```ts
const runLoop: (sessionID: SessionID) => Effect.Effect<SessionV1.WithParts> = Effect.fn("SessionPrompt.run")(
  function* (sessionID: SessionID) {
    const ctx = yield* InstanceState.context
    let structured: unknown
    let step = 0
    const session = yield* sessions.get(sessionID).pipe(Effect.orDie)

    while (true) {
      yield* status.set(sessionID, { type: "busy" })
      // ... 每步经 processor.create 拿 Handle，handle.process 发起一次 LLM 流式请求
```

```mermaid
flowchart TD
    A["HTTP request<br/>HttpApiApp.webHandler"] --> B["SessionHttpApi.prompt<br/>session.ts:293"]
    B --> C["promptSvc.prompt<br/>session/prompt.ts:1052"]
    C --> D["createUserMessage"]
    D --> E["loop() :1343"]
    E --> F["runLoop :1081<br/>while true"]
    F --> G["handle.process :1242<br/>initiates one LLM streaming request"]
    G --> H{"Result"}
    H -->|"tool call"| I["SessionTools.resolve<br/>session/tools.ts:41"]
    I --> J["tool.execute<br/>dispatched by tool/registry.ts"]
    J --> K["settleToolCall<br/>processor.ts:123"]
    K --> F
    H -->|"'stop' / 'compact' / 'continue'"| F
```

Each step returns `"stop" | "compact" | "continue"`, deciding whether the loop advances. The whole engine runs on Effect (Effect-TS dependency injection and structured concurrency run through the entire repo).

### Tool system

A tool definition is an Effect Schema (`tool/tool.ts:55-66`):

```ts
export interface Def<Parameters, M> {
  id: string
  description: string
  parameters: Parameters
  jsonSchema?: JSONSchema7
  execute(args: ..., ctx: Context): Effect.Effect<ExecuteResult<M>>
}
```

Built-in tools are registered in `tool/registry.ts:220-235` (invalid / shell / read / glob / grep / edit / write / task / fetch / todo / search / skill / patch / question / lsp / plan / execute). Dispatch happens in `session/tools.ts:81-130`: it fires the `plugin.trigger("tool.execute.before")` hook before executing, and results flow through `completeToolCall`. The bash implementation lives in `tool/shell.ts:484` (spawner.spawn).

### Permission system & the build/plan dual agents

`evaluate(permission, pattern, ...rulesets)` at `permission/index.ts:28` does wildcard matching over allow/deny/ask rulesets; when undecided, `Service.check` raises a Question to the user. The build/plan dual agents are built-in agents combined with permission rulesets (`agent/agent.ts:141-181`): plan's ruleset denies `edit` for `*`, allows only `plans/*.md`, and permits the `plan_exit` tool; when `plan_exit` in `tool/plan.ts` executes, it asks the user via a Question whether to switch to the build agent, then injects a user message tagged `agent: "build"` and keeps going. Switching agents is, at bottom, "injecting a message tagged with an agent."

### Sessions & state

Table definitions live in `packages/core/src/session/sql.ts` (`SessionTable` :22 with revert/permission columns, `MessageTable` :68, `PartTable` :82; JSON columns + drizzle sqlite). Retry is in `session/retry.ts:176` (exponential-backoff policy); revert is in `session/revert.ts:38`, built on `snapshot/index.ts:67` — each working tree gets a shadow git repo under `<data>/snapshot/<project>/<hash>`, and revert means restoring the snapshot patch. It is another implementation of "session-level rollback" (compare CodePilot's in-memory snapshot stack).

### How client/server actually lands

```mermaid
flowchart TB
    subgraph CLIENTS["Multiple clients"]
        T["TUI<br/>cli/cmd/tui.ts → RPC → worker"]
        D["Desktop app"]
        W["Web"]
        I["IDE (ACP<br/>acp/service.ts)"]
        S["SDK client<br/>x-opencode-directory header"]
    end
    T --> SRV["Local server<br/>Server.listen()"]
    D --> SRV
    W --> SRV
    I --> SRV
    S --> SRV
    SRV --> RT["workspace-routing<br/>routes to instance by directory"]
    RT --> SS["session / prompt.ts"]
    SS --> LLM["Models (75+ providers)"]
    SS --> TOOLS["tool/registry.ts"]
    SS --> DB["SQLite sessions<br/>packages/core"]
    SRV -. "SSE /event + WebSocket pty" .-> T
```

The TUI bridges fetch/EventSource into an in-process `Server.listen()` inside the worker via RPC (`cli/cmd/tui.ts:22` `createWorkerFetch`; `cli/tui/worker.ts:42`); standalone deployments use `opencode serve`. Multiple clients: the SDK's `createOpencodeClient` attaches an `x-opencode-directory` header to requests, and the server routes by directory to the right instance through the workspace-routing middleware; events stream over SSE (`GET /event`), pty runs over WebSocket; ACP is implemented in-process on top of the SDK (`acp/service.ts`).

### End-to-end code path

1. TUI input → `cli/cmd/tui.ts` → RPC fetch → `cli/tui/worker.ts:42` `Server.Default().app.fetch`
2. Server receives → `server/server.ts:41` `HttpApiApp.webHandler`
3. Routing → `routes/instance/httpapi/handlers/session.ts:293` `SessionHttpApi.prompt` → `promptSvc.prompt`
4. Loop → `session/prompt.ts:1052` `prompt()` → `createUserMessage` → `loop()` (:1343) → `runLoop` (:1081)
5. LLM + tools → `handle.process` (:1242) → `SessionTools.resolve` wraps execute → dispatch via `tool/registry.ts` → `tool/shell.ts` / `read.ts` / `edit.ts`
6. Results written back → `session/processor.ts:123` `settleToolCall` → next round continues; messages persist through `sessions.updateMessage`
7. Output → EventV2Bridge → SSE `/event` → SDK `subscribe` (`sdk.gen.ts:1149` `get.sse`) → `cli/cmd/run.ts:697` consumption loop prints

### Key files

| Path | Responsibility |
|---|---|
| `packages/opencode/src/session/prompt.ts` | main agent loop (runLoop / loop / prompt) |
| `packages/opencode/src/session/processor.ts` | streaming tool-call orchestration (toolcalls state machine) |
| `packages/opencode/src/tool/registry.ts` | tool registry (built-ins + plugins + MCP) |
| `packages/opencode/src/tool/tool.ts` | Tool.Def definition and parameter-decoding wrapper |
| `packages/opencode/src/permission/index.ts` | allow / deny / ask rule evaluation |
| `packages/opencode/src/agent/agent.ts` | built-in agents such as build / plan and permissions |
| `packages/core/src/session/sql.ts` | session / message / part tables |
| `packages/opencode/src/server/server.ts` | effect HTTP server entry |
| `packages/opencode/src/acp/service.ts` | ACP (AgentClientProtocol) service |

## 5.4 What it is NOT for

- **Enterprises that need "one architecture to last a decade"**: the Go→TS migration is complete, but the old engine packages (packages/core, packages/server) still coexist with the new engine, in a "dual-engine transition period"; migration compatibility layers will linger for a while.
- **Users who depend heavily on a GUI**: the desktop app is still beta; the main interface is the terminal TUI.
- **Users who expect "out-of-the-box productivity"**: you configure the model yourself (it bundles no model subscription), and local models require your own Ollama / vLLM setup.
- **Compared with codex**: it lacks codex's strict sandbox and full-auto offline mode. Its permission model is approval-style allow/deny, not environment isolation.

## 5.5 Quick start

```bash
# 官方安装脚本（或 Homebrew / npm）
curl -fsSL https://opencode.ai/install | bash
opencode                          # 启动 TUI
opencode run "任务"               # headless 单发
opencode --continue               # 恢复会话
# 模型配置：~/.config/opencode/ 或项目内 opencode.json
```

## 5.6 Takeaways

The keyword opencode offers the industry is decoupling: split model, tools, state, and interface apart — one server feeds four clients; pull model vendors out of the architecture so local and cloud models are equals. The most informative detail in the source is how "plan mode" is implemented: not a separate engine, but a permission ruleset (`edit: * deny` + the `plan_exit` tool) plus one "switch back to build" message injection. Permissions are config, agents are messages — that minimal model is why, at 190k stars, it can still hold "adding a capability = registering a tool." Also, MiMo-Code (Chapter 7) is forked from it, making opencode the most remixed soil among open-source harnesses.

<div class="chap-meta">
<b>Next chapter</b>Chapter 6 · kimi-code — a single-binary domestic CLI with video input and AI-native MCP configuration
</div>
