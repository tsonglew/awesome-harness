# Chapter 6 · kimi-code (Moonshot AI)

> Moonshot AI's terminal coding agent: reads and edits code, runs shell commands, searches files, fetches web pages, and autonomously plans its next move. Among domestic CLIs, it pushes the "out-of-the-box experience" the furthest: single binary, no Node.js, video input, AI-native MCP configuration.

<div class="chap-meta">
<b>Repo</b> github.com/MoonshotAI/kimi-code · <b>Author</b> Moonshot AI · <b>Language</b> TypeScript · <b>License</b> MIT · <b>stars</b> ≈ 6.0k (2026-08) · <b>Predecessor</b> kimi-cli (Python version, ≈ 10.8k stars) · <b>Source analysis baseline</b> commit e357028
</div>

## 6.1 Overview

kimi-code is the next-generation CLI of kimi-cli (the Python version); installation automatically migrates the old version's config and sessions. It hasn't followed the "desktop-ization" trend, insisting on polishing the experience inside the terminal. Yet "terminal" doesn't stop it from packing in some fairly radical features: drag a screen recording into the terminal and the agent writes code from the footage — an input modality no other major harness has. 6.0k stars isn't much among domestic peers, but its tie-in with the Kimi model family (and the K2 series' long context) gives it steady word of mouth among Kimi ecosystem users.

## 6.2 Core features

- **Single-binary one-click install**: no Node.js, no compilation — download and run. The friendliest tier for non-developer environments.
- **TUI optimized for long sessions + fast startup**: fast cold starts, fast session restore, no stutter in long conversations.
- **Video input**: drop in a screen recording (say, a captured bug repro), the agent watches it and produces code. It turns "a problem you can't explain" into "a task you can see."
- **AI-native MCP configuration**: `/mcp-config` adds or modifies MCP tools conversationally in natural language, OAuth included. Configuring tools feels like chatting — no docs required.
- **Plugin marketplace + subagents**: built-in coder / explore / plan subagents handle implementation, investigation, and planning respectively.
- **Lifecycle hooks**: gate at critical moments (e.g., before running a dangerous command). The safety strategy is "interception points," not "blanket approval."
- **ACP integration**: embed into Zed / JetBrains and other IDEs via the Agent Client Protocol — a terminal agent can serve as an IDE's engine.
- **`kimi -p` single-shot mode**, 262K context, JSON streaming output.

## 6.3 Source-level anatomy

### Repo layout (pnpm monorepo)

```
apps/kimi-code/          CLI 二进制与 TUI（src/main.ts、cli/、tui/、native/ SEA 打包）
packages/agent-core/     主 agent 引擎（loop、tools、session、permission、mcp、skill）
packages/kosong/         LLM 抽象层（generate() 流式 API、消息/工具类型）
packages/kaos/           执行环境抽象（文件/路径/进程）
packages/node-sdk/       createKimiHarness（CLI 的宿主入口）
packages/pi-tui/         TUI 差分渲染库（与 pi 的 tui 同源，被 kimi-code 复用）
packages/transcript/、minidb/、migration-legacy/、oauth/、telemetry/
packages/agent-core-v2/、kap-server/、klient/   实验性 v2 引擎
```

An interesting bit of lineage: `packages/pi-tui` and pi's (Chapter 8) TUI are the same library — terminal agent TUI rendering has become componentized.

### Entry point & agent loop

Entry chain: `apps/kimi-code/src/main.ts:143 main()` → commander → `handleMainCommand` (main.ts:46) branches to `runPrompt` (print mode) or `runShell` (TUI mode) → `runShell` (`src/cli/run-shell.ts:39`) creates `createKimiHarness` (node-sdk/src/sdk-rpc-client.ts:138) and calls `tui.start()`. User input lands at `apps/kimi-code/src/tui/kimi-tui.ts:1443`:

```ts
void session.prompt(sdkInput).catch((error: unknown) => {
  const message = formatErrorMessage(error);
  this.failSessionRequest(`Failed to send: ${message}`);
});
```

`session.prompt` enters `packages/agent-core/src/agent/turn/index.ts:166 TurnFlow.prompt` → `launch` → `turnWorker` (:400) → `runOneTurn` (:567) → the core loop `loop/run-turn.ts:89 runTurn`:

```ts
while (true) {
  signal.throwIfAborted();
  if (maxSteps !== undefined && maxSteps > 0 && steps >= maxSteps) {
    throw createMaxStepsExceededError(maxSteps);
  }
  steps += 1;
  const stepResult = await executeLoopStep({ ... });
}
```

```mermaid
flowchart TD
    A["session.prompt<br/>kimi-tui.ts:1443"] --> B["TurnFlow.prompt<br/>agent/turn/index.ts:166"]
    B --> C["launch → turnWorker :400"]
    C --> D["runOneTurn :567"]
    D --> E["runTurn (while true)<br/>loop/run-turn.ts:89"]
    E --> F["executeLoopStep<br/>loop/turn-step.ts:79"]
    F --> G["KosongLLM.stream<br/>kosong generate()"]
    G --> H{"Tool call?"}
    H -->|"No"| I["step ends, next step or wrap-up"]
    H -->|"Yes"| J["runToolCallBatch<br/>loop/tool-call.ts:138"]
    J --> K["prepareToolCall :291<br/>PreToolUse hooks + permissions"]
    K --> L["ToolScheduler<br/>loop/tool-scheduler.ts:24"]
    L --> M["execution.execute(ctx)"]
    M --> N["tool.result event → result into context"]
    N --> E
    I --> E
```

Model calls are wrapped in an `LLM` interface (`loop/llm.ts`), implemented by `KosongLLM` (`agent/turn/kosong-llm.ts:69`) on top of the kosong package's `generate()` (completion budgets, media-degradation retries). Tool orchestration: `loop/tool-call.ts:138 runToolCallBatch` → `prepareToolCall` → `ToolScheduler` (`loop/tool-scheduler.ts:24`, parallel or queued by resource-access conflicts, results returned in provider order).

### Tool system

The core contract is in `loop/types.ts:157`:

```ts
export interface ExecutableTool<Input = unknown> extends Tool {
  resolveExecution(input: Input): ToolExecution | Promise<ToolExecution>;
}
// RunnableToolExecution: accesses / display / approvalRule / matchesRule / execute
```

Built-in tools live in `tools/builtin/`: `shell/bash.ts` BashTool, `file/read/write/edit/glob/grep/read-media.ts`, `web/web-search|fetch-url.ts`, `state/todo-list.ts`, `collaboration/` (AskUserQuestion, agent-swarm), and more. Assembly and dispatch happen in `agent/tool/index.ts`: `builtinTools: Map<string, BuiltinTool>` (:49), `mcpTools: Map<string, McpToolEntry>` (:52), and the `loopTools` getter (:956) merges built-ins + MCP by progressive disclosure; MCP tools are named `mcp__<server>__<tool>` (`mcp/tool-naming.ts`).

### Permissions & hooks

`PermissionManager.beforeToolCall` (`agent/permission/index.ts:96`) walks the policy set, and `PreToolCallHookPermissionPolicy` (`policies/pre-tool-call-hook.ts:10`) fires the `PreToolUse` lifecycle hook:

```ts
const hookResult = await this.agent.hooks?.triggerBlock('PreToolUse', {
  matcherValue: context.toolCall.name,
  signal: context.signal,
  inputData: { toolName: context.toolCall.name, toolInput: ..., toolCallId: ... },
});
```

The trigger point: `loop/tool-call.ts:291 prepareToolCall` runs `runPrepareToolExecutionHook` first (:412, may mutate params or block), then `runAuthorizeToolExecutionHook` (:469). Other policies: `fallback-ask.ts`, `yolo-mode-approve.ts`, `plan-mode-*`, `user-configured-rules.ts`; the mode is governed by `PermissionManager.mode` (manual / auto / yolo). "Hooks gating dangerous calls" is exactly this in code: the permission decision is itself a policy slot, and hooks are one implementation inside it.

### Sessions & state

`resolveKimiHome()` at `config/path.ts:5` → `KIMI_CODE_HOME` or `~/.kimi-code`; config is `config.toml`. Migration: `config/migrations.ts` records executed migrations in a marker file `<home>/migrations-effort.json`; `packages/migration-legacy/` migrates the old `~/.kimi/` (kimi-cli) into `~/.kimi-code/`. Session storage: `sessionsDir = join(homeDir, 'sessions')` in `session/store/session-store.ts:75`, each session under `sessions/<workdir-key>/<id>/`, with `state.json` for status and one `wire.jsonl` per agent subdirectory (:588/688).

### Signature mechanics: video input, /mcp-config, SEA packaging

- **Video input does no ffmpeg frame extraction.** `tools/support/video-delivery.ts:78 deliverVideoContent`: prefer the provider's video upload channel (`ms://<id>` reference), fall back to base64 `data:` inline:

```mermaid
flowchart LR
    A["User drops in a screen recording"] --> B["ReadMediaFile<br/>tools/builtin/file/read-media.ts:301"]
    B --> C["deliverVideoContent<br/>video-delivery.ts:78"]
    C --> D{"Does provider support video upload?"}
    D -->|"Yes"| E["Upload channel<br/>ms://&lt;id&gt; reference"]
    D -->|"No"| F["base64 data: inline<br/>video_url fallback"]
    E --> G["Model consumes video directly<br/>resolvePromptMedia"]
    F --> G
```

```ts
return {
  type: 'video_url',
  videoUrl: { url: `data:${input.mimeType};base64,${base64}` },
};
```

`ReadMediaFile` (`tools/builtin/file/read-media.ts:301`) and turn-level media resolution (`resolvePromptMedia` inside `runOneTurn`) share this channel. The model must be able to consume video directly — which is also why it is tied to the Kimi model family.

- **`/mcp-config` is not command code — it's a conversational skill**: `packages/agent-core/src/skill/builtin/mcp-config.md` (metadata `disableModelInvocation: true`); the model follows the skill's flow to perform login and edit `mcp.json` in three steps. That explains why it "feels like chatting."
- **The single binary is Node SEA** (Single Executable Application), not pkg: a five-step pipeline in `apps/kimi-code/scripts/native/{01-bundle,02-sea-blob,03-inject,04-sign,05-verify}.mjs`; `build.mjs` requires Node ≥24.15; minidb's text-build worker is injected as a SEA worker.

### End-to-end code path

1. Input: `kimi-tui.ts:1443 session.prompt` (print mode is `cli/run-prompt.ts:647`)
2. Enqueue: `session/index.ts` → `agent/turn/index.ts:166 TurnFlow.prompt` → `launch`
3. Loop: `turn/index.ts:400 turnWorker` → :567 `runOneTurn` → `loop/run-turn.ts:89 runTurn` (while true)
4. Model call: `loop/turn-step.ts:79 executeLoopStep` → `KosongLLM.stream` → kosong `generate()`
5. Tool execution: `loop/tool-call.ts:138 runToolCallBatch` → :291 `prepareToolCall` (hooks + permissions) → `ToolScheduler` → `execution.execute(ctx)`
6. Results: `tool-call.ts` finalize → `dispatchEvent({type:'tool.result'})` (:167-171), result into context
7. Output: `apps/kimi-code/src/tui/controllers/streaming-ui.ts`; print mode uses `PromptJsonWriter/PromptTranscriptWriter` in `run-prompt.ts:468`

### Key files

| Path | Responsibility |
|---|---|
| `apps/kimi-code/src/main.ts` | process entry / commander dispatch |
| `apps/kimi-code/src/cli/run-shell.ts` / `run-prompt.ts` | TUI mode / headless mode hosts |
| `packages/agent-core/src/loop/run-turn.ts` | turn-level loop (convergence / step cap) |
| `packages/agent-core/src/loop/turn-step.ts` | single step (provider call + retry + degradation) |
| `packages/agent-core/src/loop/tool-call.ts` | full tool-call flow (hooks / permissions / scheduling / results) |
| `packages/agent-core/src/agent/permission/` | PermissionManager + policy set |
| `packages/agent-core/src/agent/tool/index.ts` | built-in + MCP tool tables, loopTools |
| `packages/agent-core/src/tools/builtin/` | built-in tools (Bash / Read / Write / Edit / …) |
| `packages/agent-core/src/mcp/` | MCP client and tool naming |
| `packages/agent-core/src/config/path.ts` / `migrations.ts` | home / config paths and migrations |
| `packages/agent-core/src/session/store/session-store.ts` | session directories / state.json / wire.jsonl |
| `packages/agent-core/src/tools/support/video-delivery.ts` | video upload / inline delivery |
| `packages/agent-core/src/skill/builtin/mcp-config.md` | /mcp-config conversational skill |
| `apps/kimi-code/scripts/native/build.mjs` | SEA packaging |

## 6.4 What it is NOT for

- **Deep users of non-Kimi ecosystems**: OpenAI-compatible APIs are supported, but subscription login and long-context optimization all revolve around Kimi models. If you don't use Kimi at all, the video-input advantage remains, but the overall fit takes a hit.
- **Users who need a GUI / web interface**: it is a pure terminal tool.
- **Users who want "full autonomous delegation"**: hook gating is "a checkpoint," not "sandbox isolation." For unattended full-auto scenarios, codex's sandbox mode is a better fit.
- **Enterprise security-audit scenarios**: the permission model is hook-based rather than sandbox-based, lacking codex-style environment-isolation backing.

## 6.5 Quick start

```bash
# 安装脚本见 README（单二进制，免 Node.js）
kimi                                          # 交互式 TUI
kimi -p "帮我看看这个项目怎么跑起来"          # 单发模式
kimi /mcp-config                              # 对话式配置 MCP 工具
# 登录：Kimi 账号 OAuth，或配置 Moonshot Open Platform API key
```

## 6.6 Takeaways

The lesson from kimi-code: the terminal's experience ceiling hasn't been reached. While others compete on sandboxes and parallelism, it competes on "the other end of the input" — dragging video into the terminal, configuring MCP in natural language, both lowering the cost of "explaining the task clearly." The three most informative points in the source: video input does no frame-extraction preprocessing — it relies on the provider's video channel (which also explains its deep Kimi-model coupling); `/mcp-config` is a skill, not a command ("AI-native config" means writing the configuration flow into the prompt); and the single binary is packaged by a five-step Node SEA pipeline. And sharing the same TUI library as pi is one more piece of the "harness componentization" puzzle.

<div class="chap-meta">
<b>Next chapter</b>Chapter 7 · MiMo-Code — a deep fork of opencode: KV-cache checkpoints and four-layer persistent memory
</div>
