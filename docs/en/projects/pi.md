# Chapter 8 · pi (badlogic)

> "I hated every coding agent, so I wrote my own." A minimalist terminal coding agent + a reusable agent toolkit. Four built-in tools (read / write / edit / bash), a system prompt under 1000 tokens, no subagents, no permission popups, no plan mode — every inch of the agent's black box laid open for you to see.

<div class="chap-meta">
<b>Repo</b> github.com/earendil-works/pi (formerly badlogic/pi-mono) · <b>Author</b> Mario Zechner (badlogic, creator of libGDX) · <b>Language</b> TypeScript (monorepo) · <b>License</b> MIT · <b>Stars</b> ≈ 84k (2026-08) · <b>Source analysis baseline</b> commit 588915e
</div>

## 8.1 Overview

pi is by Mario Zechner, the creator of libGDX (the Java game framework). He wrote his own agent out of frustration that every agent on the market is an unexplainable black box — and unexpectedly racked up 84k stars on GitHub. Turns out "minimal + transparent" is itself a product. pi is not a single CLI but an agent-toolkit monorepo: the "coding agent" is merely its first finished product, and the whole set of packages can be reused to build your own agent.

## 8.2 Core Features

- **Exactly four built-in tools**: `read`, `write`, `edit`, `bash` — a stark contrast to mainstream harnesses with a dozen or two tools. The author's view: the more tools there are, the less explainable "why the model picked it" becomes.
- **A system prompt under 1000 tokens**: the entire "persona and rules" of the agent squeezed into less than a thousand tokens. The prompt is short enough to read in full, so the agent's behavioral boundaries are fully auditable.
- **Three deliberately excluded things**: subagents, permission popups, and plan mode. The author sees these three as "responsibility-avoiding" designs that make an agent look stronger while actually making it harder to hold accountable.
- **A custom differential-rendering TUI (pi-tui)**: built only for pi's rendering needs, avoiding the flicker and redundant redraws of generic TUI frameworks.
- **Session tree**: sessions can be forked and compacted, stored as JSONL. A session is a branching history, not a one-way line.
- **Four run modes**: interactive (TUI), print (one-shot output), JSON (structured output), RPC / SDK (programmatic calls). One agent core, four faces.
- **extensions / skills / packages**: extension mechanisms exist without stealing the show.
- **Sessions can be published to Hugging Face**: real agent sessions become public datasets for open-source agent research — unique among its peers.

## 8.3 Source-Level Anatomy

### Repo layout (npm workspaces, with a clear dependency direction)

```
packages/ai               pi-ai：统一 LLM API、40+ provider、订阅 OAuth（无内部依赖）
packages/agent            pi-agent-core：通用 agent 循环与状态（只依赖 pi-ai）
packages/coding-agent     pi-coding-agent：CLI、四内置工具、会话树、四种模式
packages/tui              pi-tui：TUI 库
packages/client + protocol  CBOR 远程会话协议
packages/server、storage/sqlite-node、evals
```

The dependency chain is one-way: `pi-ai ← pi-agent-core ← pi-coding-agent`, with `pi-tui` off to the side. If you want to reuse components, you can start at any layer.

### Entry point & agent loop

`pi` bin → `dist/cli.js` → `src/cli.ts:20 main()` → `src/main.ts`. `main.ts:109 resolveAppMode` dispatches the four modes:

```ts
if (parsed.mode === "rpc") return "rpc";
if (parsed.mode === "json") return "json";
if (parsed.print || !stdinIsTTY || !stdoutIsTTY) return "print";
return "interactive";
```

```mermaid
flowchart TD
    A["main.ts:109 resolveAppMode"] --> B{"--mode rpc?"}
    B -->|"yes"| RPC["rpc mode<br/>rpc-mode.ts runRpcMode<br/>CBOR remote session"]
    B -->|"no"| C{"--mode json?"}
    C -->|"yes"| JSON["json mode<br/>modes/json-event.ts toJsonEvent"]
    C -->|"no"| D{"--print or non-TTY?"}
    D -->|"yes"| PRINT["print mode<br/>print-mode.ts runPrintMode"]
    D -->|"no"| TUI["interactive mode<br/>interactive-mode.ts run()"]
    RPC --> K["same core: Agent.prompt → runAgentLoop"]
    JSON --> K
    PRINT --> K
    TUI --> K
```

Interactive mode: `modes/interactive/interactive-mode.ts:987 run()` main loop → :1072 `await this.session.prompt(userInput)`. The call chain: `AgentSession.prompt` (`core/agent-session.ts:305`) → `_runAgentPrompt` (:1064, agent.prompt plus retry/compact continuation) → `packages/agent/src/agent.ts:346 Agent.prompt` → `runPromptMessages` (:405) → `agent-loop.ts:95 runAgentLoop` → :155 `runLoop` (outer while handling follow-up / steer messages, inner while handling tool calls). The model call is at :299 `streamAssistantResponse` → `streamSimple` (`pi-ai/compat.ts:275`, dispatched to the concrete provider via apiProviderRegistry). Tool execution: :411 `executeToolCalls` → :666 `executePreparedToolCall` — **straight to `tool.execute`**, no approval layer.

### Tool system: the four tools live in coding-agent, not agent-core

One important architectural fact: the four built-in tools are implemented in **pi-coding-agent** (`core/tools/read.ts` createReadTool :349, `bash.ts` createBashTool :497, `edit.ts`, `write.ts`), while pi-agent-core only defines the contract and dispatch and implements no tools at all. The definition flow: TypeBox schema + `ToolDefinition` (`extensions/types.ts`) → `tool-definition-wrapper.ts wrapToolDefinition` converts it into pi-agent-core's `AgentTool`:

```ts
// packages/agent/src/types.ts:380
export interface AgentTool<...> extends Tool<TParameters> {
  label: string;
  prepareArguments?: (args: unknown) => Static<TParameters>;
  execute: (toolCallId, params, signal?, onUpdate?) => Promise<AgentToolResult<TDetails>>;
  executionMode?: ToolExecutionMode; // "sequential" | "parallel"
}
```

Assembly: `core/tools/index.ts:168 createCodingTools` returns `[read, bash, edit, write]`. **The four tools are not "not built yet", they are "exactly four"** — want a fifth? Add one entry to the `createCodingTools` array. But the author does not plan to.

### Permissions & sandbox: the reality at the code level

`executePreparedToolCall` (`agent-loop.ts:666`) executes default tools unconditionally:

```ts
const result = await prepared.tool.execute(
  prepared.toolCall.id, prepared.args as never, signal, (partialResult) => { ... });
```

The only pre-execution hook is `config.beforeToolCall` (called inside `agent-loop.ts:600 prepareToolCall`, can `block`), but coding-agent only uses it to pass through `tool_call` events — it does not gate default tools (`core/agent-session.ts:480`: `if (!runner.hasHandlers("tool_call")) return undefined`). bash has no dangerous-command gate, only an injectable `BashSpawnHook` (rewrites the context before spawn, for sandbox extensions) — security isolation is left to external extensions.

### Sessions & state: the JSONL session tree

`core/session-manager.ts`: files live at `<agentDir>/sessions/--<cwd 编码>--/<ts>_<id>.jsonl` (`getDefaultSessionDirPath` :476; `agentDir` defaults to `~/.pi/agent`). Each line is one entry (`SessionHeader` plus types like `message / compaction / branch_summary / custom / label`); `parentId` chains entries into a tree, and `leafId` points at the current leaf (`SessionManager` :855; `_appendEntry` :1044 appends and persists). **Fork**: `createBranchedSession` (:1412) keeps the path along `getBranch(leafId)`, re-links without labels, writes a new `<ts>_<id>.jsonl` and records a `parentSession` header. **Compact**: a `CompactionEntry` (with `firstKeptEntryId`) plus `buildSessionContext` (:418) replays along the leaf path, omitting old entries; summaries are generated in `core/compaction/compaction.ts`. Persistence trigger: `agent-session.ts:656` calls `appendMessage(event.message)` in the `message_end` event — **a session is just lines of JSONL: diffable, greppable, publishable**.

```mermaid
flowchart TB
    S0["Session header<br/>sessions/--cwd--/&lt;ts&gt;_&lt;id&gt;.jsonl"] --> S1["entry 1 (message)"]
    S1 --> S2["entry 2 (message)"]
    S2 --> S3["entry 3 (tool_call…)"]
    S3 -->|"fork: createBranchedSession :1412"| B1["branch: entry 4' (message)<br/>new file, parentSession header"]
    S3 -->|"continue on main line"| S4["entry 4 (message)"]
    B1 --> B2["branch continues…"]
    S4 -->|"compact: CompactionEntry<br/>+ buildSessionContext :418"| CP["summary entry<br/>old entries omitted on replay"]
    CP --> S5["new messages continue"]
    S5 --> LEAF["leafId points to the current leaf"]
```

### Signature mechanics: the system prompt and subscription sign-in

**System prompt** (`core/system-prompt.ts buildSystemPrompt`): with no context files or skills, the body runs about 300 tokens — "You are an expert coding assistant operating inside pi…" + `Available tools:` one line per tool + a few `Guidelines:` + pointers to doc paths + the current working directory. Short enough to read in full.

**Subscription sign-in** (all inside pi-ai `src/auth/oauth/`; `load.ts` uses dynamic import to load on demand and dodge bundler analysis):

| Subscription | Implementation | Mechanism |
|---|---|---|
| Claude Pro / Max | `anthropic.ts` | OAuth PKCE, `claude.ai/oauth/authorize`, local `localhost:53692/callback`, scope includes `org:create_api_key user:inference user:sessions:claude_code user:mcp_servers`, exchanges create_api_key for an API key |
| ChatGPT Plus | `openai-codex.ts` | `auth.openai.com` PKCE + `localhost:1455/auth/callback`, plus a device code flow |
| Copilot | `github-copilot.ts` | device code flow (`/login/device/code` → `copilot_internal/v2/token`), impersonating VS Code with the `GitHubCopilotChat/0.35.0` header |

Credentials go to `~/.pi/agent/auth.json` (mode 0600). "Your subscription price is the cost" is, in code, exactly these three OAuth implementations.

### End-to-end code path

1. Input: `interactive-mode.ts:1072 session.prompt(userInput)` (print mode: `print-mode.ts runPrintMode`; rpc mode: `rpc-mode.ts runRpcMode`)
2. Enqueue: `agent-session.ts:305 AgentSession.prompt` → :1064 `_runAgentPrompt` → `agent.ts:346 Agent.prompt` → :405 `runPromptMessages`
3. Loop: `agent-loop.ts:95 runAgentLoop` → :155 `runLoop` (outer loop steer / follow-up + inner loop tool batching)
4. Model call: `agent-loop.ts:299 streamAssistantResponse` → `streamSimple` (`pi-ai/compat.ts:275`) → provider stream → :333-359 event replay
5. Tool execution: `agent-loop.ts:411 executeToolCalls` → :600 `prepareToolCall` (validation + beforeToolCall) → :666 `executePreparedToolCall` → `tool.execute` (bash / read / write / edit)
6. Round-trip: toolResult messages pushed into `currentContext.messages` + `newMessages` (agent-loop.ts:218-221) → `turn_end` / `agent_end` events
7. Output / persistence: `agent-session.ts:640 _handleAgentEvent` forwards to the UI and :656 `appendMessage` writes to disk; TUI rendering (pi-tui), print mode writes to stdout

### Key files

| Path | Responsibility |
|---|---|
| `packages/coding-agent/src/cli.ts` | `pi` binary entry point |
| `packages/coding-agent/src/main.ts` | Mode parsing and dispatch across the four modes |
| `packages/coding-agent/src/modes/interactive/interactive-mode.ts` | TUI interactive main loop |
| `packages/coding-agent/src/core/agent-session.ts` | Session lifecycle / event persistence / retry / compact coordination |
| `packages/agent/src/agent-loop.ts` | Generic agent loop (steer / tool batching / streaming) |
| `packages/agent/src/agent.ts` | Agent state machine (prompt / steer / followUp) |
| `packages/ai/src/compat.ts` | Unified model call via streamSimple / stream |
| `packages/coding-agent/src/core/tools/` | The four built-in tools: read / write / edit / bash |
| `packages/coding-agent/src/core/session-manager.ts` | JSONL session tree / fork / compact |
| `packages/coding-agent/src/core/system-prompt.ts` | Default system prompt |
| `packages/ai/src/auth/oauth/` | Claude Pro / ChatGPT / Copilot subscription OAuth |

## 8.4 What It Is NOT For

- **Enterprise / production environments**: no built-in approval or sandbox — it runs bare by default. You must wrap it in a container or policy sandbox yourself; the security burden is on the user. This is not an oversight, it is a design choice.
- **Users who want "a human to step in when the agent can't handle it"**: no permission popups means no human-in-the-loop handoff points — the model executes every command directly. The faint of heart should proceed with caution.
- **Long, complex tasks**: the minimalist core has no memory tiers, no checkpoint subagent, no judge-based acceptance. Large refactors beyond 100 steps are not its home turf (that is MiMo-Code's territory).
- **Users expecting a complete agent out of the box**: the monorepo's toolkit orientation means some capabilities (like a Slack bot or pods) have to be assembled by you.

## 8.5 Quick Start

```bash
# 安装方式见仓库 README（npm 包发布）
pi                                             # 交互式 TUI
pi "直接改掉所有的 console.log"                 # 单发模式
pi --json "…"                                  # JSON 输出
# 用你的订阅账号：登录 Claude Pro / ChatGPT Plus / Copilot 即可
```

## 8.6 Takeaways

pi is this book's counter-example: it proves that when a whole field is frantically adding features, subtraction is itself a blue ocean. Four tools, a thousand-token prompt, zero popups — in exchange you get full explainability, a decision space for the agent small enough to replay and review. The most honest detail in the source is that line of unconditional `tool.execute` in `executePreparedToolCall` — the missing approval layer is not something forgotten, it is deliberate. And "subscription price is the cost" in pi-ai is three serious OAuth implementations (including the trick of faking a VS Code header to freeload off Copilot). The fact that it shares the same TUI library with kimi-code says something: in 2026, agent development is being componentized — the LLM access layer, the runtime layer, and the UI layer are building blocks that can be used independently.

<div class="chap-meta">
<b>Next chapter</b>Part III · The desktop & workbench school — starting with Chapter 9, CodePilot
</div>
