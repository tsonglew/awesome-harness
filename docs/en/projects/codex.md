# Chapter 3 · codex (OpenAI)

> OpenAI's official terminal coding agent — "a lightweight coding agent that lives in your terminal." It treats safety as an engineering discipline: sandboxing, three-tier approval, and fully automatic offline mode. By design, the agent is never allowed to run unsupervised.

<div class="chap-meta">
<b>Repo</b> github.com/openai/codex · <b>Author</b> OpenAI · <b>Language</b> Rust core + TypeScript layer · <b>License</b> Apache-2.0 · <b>stars</b> ≈ 104k (2026-08) · <b>Source analysis baseline</b> commit 1fe6be9
</div>

## 3.1 Overview

codex shipped in April 2025 alongside GPT-5, OpenAI's official answer to the "terminal coding agent." It doesn't chase a flashy interface — one plain terminal session, with all of its energy spent on control: you can dictate precisely what the agent can touch, what it may modify, and which environment it runs in. It is also the only major harness that treats "full-auto + sandboxed offline" as a first-class mode. At 104k stars, it sits in the top tier of terminal agents.

## 3.2 Core features

- **Four run modes**: interactive session, single prompt (`-p`), quiet mode (`-q`), and full-auto mode (`--approval-mode full-auto`). The first three serve human-in-the-loop work; the fourth is for delegating batch jobs.
- **Sandbox by default**: enabled automatically in full-auto mode, cutting off the network and restricting filesystem reach. The agent can only work inside its own plot of land — no external calls, no stepping out of bounds.
- **Three-tier approval**: `suggest` (read-only, proposes changes without touching files) → `auto-edit` (may modify files) → `full-auto` (fully automatic). The task's risk decides the mode, instead of interrupting the user at every step.
- **Subagents for parallel subtasks** (multi-agent v2): the main agent can spawn subagents to handle subtasks in parallel, with configurable sub-model and concurrency. Parallel-friendly tasks such as code review and cross-file investigation benefit the most.
- **MCP client**: plug in any MCP tool server.
- **AGENTS.md project instructions** + `~/.codex/config.toml` global config: project-level rules (how to run tests, what not to touch) are separated from user-level preferences.
- **Multimodal input**: paste a screenshot directly and let the agent "look" at the UI and the error to fix it.
- **Thread history**: session paging, `--resume` restore, history search.
- **`/import` migration**: move settings and sessions over from Cursor or Claude Code in one step.

## 3.3 Source-level anatomy

### Repo layout (codex-rs Rust workspace)

```
cli/                 入口 + TUI 启动
core/                核心：session（循环）/ tools / sandboxing / agent（子代理）/ exec
tui/                 终端界面
tools/               ToolSpec 与工具 schema
thread-store/        会话 JSONL 落盘
state/               SQLite 元数据镜像
sandboxing/、bwrap/、linux-sandbox/   平台沙箱
network-proxy/       断网代理（按网络策略放行/拒绝）
exec-server/         执行环境守护进程
mcp-server/          MCP 服务端
```

### Entry point & agent loop

Entry point `cli/src/main.rs:979 fn main()` → `run_interactive_tui` (:2368). The core loop is `core/src/session/turn.rs:150 run_turn` — a structure of "assemble context in a loop → call the model → reap tool futures":

```rust
// turn.rs:272
loop {
    let pending_input = if can_drain_pending_input { ... };
    if run_hooks_and_record_inputs(&sess, &turn_context, &pending_input).await { break; }
    let sampling_request_input: Vec<ResponseItem> = async {
        sess.clone_history().await.for_prompt(&turn_context.model_info.input_modalities)
    }.instrument(...).await;                    // 上下文拼接
    run_sampling_request(..., sampling_request_input, ...).await   // 模型调用
    // ...
}
```

Drawn out, the full loop looks like this:

```mermaid
flowchart TD
    A["User input<br/>submit_user_input"] --> B["run_turn<br/>turn.rs:150"]
    B --> C["Loop begins<br/>turn.rs:272"]
    C --> D["Assemble context<br/>clone_history.for_prompt"]
    D --> E["Model call<br/>run_sampling_request → client_session.stream"]
    E --> F{"In-stream event"}
    F -->|"Text"| G["emit_streamed_assistant_text_delta<br/>TUI renders"]
    F -->|"FunctionCall"| H["handle_output_item_done<br/>push to in_flight queue"]
    H --> I["dispatch_tool_call<br/>router.rs:210"]
    I --> J["orchestrator.run<br/>approval + sandbox + execution"]
    J --> K["drain_in_flight collects results<br/>record_conversation_items"]
    K --> C
    G --> C
```

Model calls go through `try_run_sampling_request` (turn.rs:2144) → `client_session.stream(prompt, ...)` (:2184) on the Responses API (WebSocket-capable). Streaming `FunctionCall`s are turned into `tool_future`s by `handle_output_item_done` and pushed onto `in_flight.push_back(tool_future)` (turn.rs:2351); `drain_in_flight` (:2100) reaps the results and writes them back via `record_conversation_items`. **This is exactly where the "parallelism" of parallel subagents lives in code**: the in_flight queue lets multiple tool futures fly at the same time.

### Tool system

Tools are Rust structs implementing the trait `CoreToolRuntime: ToolExecutor<ToolInvocation>` (`core/src/tools/registry.rs`), with schemas described by `codex_tools::ToolSpec` (serialized into the Responses API's three kinds: function / namespace / web_search). Dispatch chain: `router.rs:210 dispatch_tool_call_with_code_mode_result` → `orchestrator.rs:137 run` (approval + sandbox + retry orchestration).

One counterintuitive fact: codex has no standalone built-in "read file" tool — reading files goes through the MCP filesystem handler. The built-ins are `tool_search`, `view_image`, and the in-session tools (`request_permissions`, `plan`, `sleep`, `multi_agents`). Writing files goes through `apply_patch` (`tools/runtimes/apply_patch.rs:226`, `codex_apply_patch::apply_patch`); running commands goes through `tools/runtimes/shell.rs:250 run` → `core/src/exec.rs:432 execute_exec_request`.

### Permissions & sandbox: what three-tier approval looks like in code

Three-tier approval = `SandboxMode` (protocol/config_types.rs:86: `read-only` / `workspace-write` / `danger-full-access`) + `AskForApproval`. The decision lives in `tools/sandboxing.rs:205 default_exec_approval_requirement`:

```rust
let needs_approval = match policy {
    AskForApproval::Never => false,
    AskForApproval::OnRequest | AskForApproval::Granular(_) =>
        matches!(file_system_sandbox_policy.kind, FileSystemSandboxKind::Restricted),
    AskForApproval::UnlessTrusted => true,
};
```

`orchestrator.rs` branches on `ExecApprovalRequirement::{Skip, Forbidden, NeedsApproval}`; when approval is required, `approvals.rs:190 resolve_tool_approval` → `ApprovalReviewer::{User, Guardian}` (User shows a TUI dialog; Guardian runs an automatic review). The full decision chain:

```mermaid
flowchart TD
    A["Tool call arrives"] --> B{"SandboxMode<br/>protocol/config_types.rs:86"}
    B -->|"read-only"| C["suggest: read-only diagnosis<br/>no writes"]
    B -->|"workspace-write"| D{"AskForApproval policy"}
    B -->|"danger-full-access"| E["full-auto<br/>sandboxed, offline execution"]
    D -->|"Never / UnlessTrusted"| F["Execute directly"]
    D -->|"OnRequest"| G["resolve_tool_approval<br/>approvals.rs:190"]
    G --> H{"ApprovalReviewer"}
    H -->|"User"| I["TUI dialog asks user"]
    H -->|"Guardian"| J["Automatic review"]
    I --> K["Execute or reject"]
    J --> K
    E --> L["network-proxy<br/>allow/deny per network policy"]
    L --> K
    F --> K
```

The sandbox is platform-level (`sandboxing/src/manager.rs:35`): `SandboxType::{None, MacosSeatbelt, LinuxSeccomp, WindowsRestrictedToken}`, transforming commands with bwrap / seatbelt / restricted tokens. Offline mode is built from the `CODEX_SANDBOX_NETWORK_DISABLED` env var in `spawn.rs:20` plus the `network-proxy` crate (a MITM / SOCKS5 proxy that allows or denies traffic per network policy, `network_policy.rs:138 deny`). "Full-auto offline" is not a config flag — it's implemented in two layers: process environment plus a traffic proxy.

### Sessions & state

JSONL rollouts are primary, SQLite is the index: `thread-store/` holds thread history (`store.rs:124 read_thread_by_rollout_path`), and `state/` mirrors metadata. The resume path: TUI `app_server_session.rs:618 resume_thread` → `ClientRequest::ThreadResume` → `thread_manager.rs` builds `InitialHistory::Resumed` (:1661) → `CodexThread` replays from the rollout.

### The source-level reality of subagents (multi-agent v2)

Subagents are not separate processes — they are **separate `CodexThread`s inside the same process**: the model calls the `multi_agents::spawn_agent` tool → `handlers/multi_agents/spawn.rs:44 handle_spawn_agent` → `thread_manager.rs:807 start_thread` / :1607 spawn_thread. Each subagent runs its own turn loop and talks to the main agent through a mailbox set of tools: `send_input` / `wait` / `close_agent` / `resume_agent`. `session/multi_agents.rs:39 effective_multi_agent_mode` enables this per `MultiAgentVersion::V2`. Fork subagents exist too (`spawn_subagent`, thread_manager.rs:836).

### End-to-end code path

1. User input: `cli/src/main.rs:979 main` → TUI submit → `CodexThread::submit_user_input...` (codex_thread.rs:285) → `run_turn` (turn.rs:150)
2. Loop: turn.rs:272 `loop`, `capture_step_context` takes a snapshot
3. Context assembly: `sess.clone_history().await.for_prompt(...)` (turn.rs:334)
4. Model call: `run_sampling_request` (turn.rs:1316) → `try_run_sampling_request` (:2144) → `client_session.stream` (:2184)
5. Tool execution: in-stream `OutputItemDone` → `handle_output_item_done` → `dispatch_tool_call` (router.rs:210) → `orchestrator.run` (orchestrator.rs:137) → runtime `run` (shell.rs:250) → `execute_exec_request` (exec.rs:432)
6. Results written back: the in_flight future produces `FunctionCallOutput` → `drain_in_flight` (:2100) `record_conversation_items`
7. Output: `emit_streamed_assistant_text_delta` (turn.rs:1883) → TUI rendering

### Key files

| Path | Responsibility |
|---|---|
| `codex-rs/cli/src/main.rs` | CLI entry point, resume / fork arguments |
| `codex-rs/core/src/session/turn.rs` | turn loop / sampling / tool orchestration |
| `codex-rs/core/src/session/turn_context.rs` | approval / sandbox policy access |
| `codex-rs/core/src/tools/orchestrator.rs` | approval + sandbox + execution orchestration |
| `codex-rs/core/src/tools/approvals.rs` | approval resolution (User / Guardian) |
| `codex-rs/core/src/tools/runtimes/{shell,apply_patch}.rs` | shell / file-write runtimes |
| `codex-rs/core/src/exec.rs` | local process execution |
| `codex-rs/core/src/tools/handlers/multi_agents/` | subagent spawn / send_input / wait |
| `codex-rs/core/src/thread_manager.rs` | thread lifecycle / resume |
| `codex-rs/sandboxing/src` | platform sandbox transforms |
| `codex-rs/network-proxy/src` | network policy / MITM proxy |
| `codex-rs/thread-store`, `state` | JSONL + SQLite session storage |

## 3.4 What it is NOT for

- **Users without a ChatGPT subscription who don't want to configure a third-party key**: authentication is a hard gate. API keys and compatible providers are supported, but the subscription is the primary path.
- **Heavy GUI preference**: codex is a pure terminal tool — no desktop app, no visual panels; you read diffs in the terminal.
- **Scenarios where "the model should decide when to ask the human"**: codex's philosophy is that the human sets the mode. You decide up front how much freedom it gets; it never decides mid-task whether to check in.
- **Sandbox blind spots**: for projects that depend on the network (pulling packages, calling APIs), the offline sandbox needs extra allowlisting — there is a learning curve at first.

## 3.5 Quick start

```bash
npm install -g @openai/codex   # 全局安装
codex login                    # ChatGPT 账号登录（或配置 API key）
codex                          # 交互式会话
codex -q "把 README 的表格转成 markdown"   # 单发模式
codex --approval-mode full-auto "修好所有失败的测试"  # 全自动 + 沙箱
codex --resume                 # 恢复上一次会话
```

## 3.6 Takeaways

The most instructive thing about codex is that constraints became the selling point. While other harnesses race on tool counts and interface flashiness, it focused on "letting even an untrusted agent work safely": running offline inside a sandbox is exactly what makes full-auto mode safe enough for production. Two details in the source stand out. First, "offline" is implemented in two layers — a process environment variable plus a MITM traffic proxy — not a single config flag. Second, parallel subagents are just multiple `CodexThread`s in the same process passing messages through mailbox tools, with no extra scheduling framework. If you want to understand how a safety philosophy shapes a product, this is a good specimen.

<div class="chap-meta">
<b>Next chapter</b>Chapter 4 · grok-build — xAI's full-screen TUI harness, all-Rust, zero-config compatibility with the Claude Code ecosystem
</div>
