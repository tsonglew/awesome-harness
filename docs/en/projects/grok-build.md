# Chapter 4 · grok-build (xAI)

> xAI's open-source terminal coding agent harness: a full-screen, mouse-driven TUI that runs interactively, headless, or embedded in an IDE via ACP. It is the first major vendor to open-source an entire harness — TUI, runtime, tools, sandbox, and extension system, all public.

<div class="chap-meta">
<b>Repo</b> github.com/xai-org/grok-build · <b>Author</b> xAI · <b>Language</b> Rust · <b>License</b> Apache-2.0 (public tree is a read-only snapshot; no external PRs accepted) · <b>stars</b> ≈ 24.2k (2026-08) · <b>Source analysis baseline</b> commit ed6d543
</div>

## 4.1 Overview

grok-build was open-sourced in July 2026 as xAI's complete answer to the terminal coding agent. Unlike codex's plain-terminal approach, it pushes the TUI all the way: full-screen, mouse-clickable, inline diff previews — a near-IDE feel inside a terminal. It is also the harness with the deepest Claude Code ecosystem compatibility: it reads `CLAUDE.md`, and the skills / agents / MCPs / hooks / rules under `.claude/`, with zero configuration. Existing Claude Code assets can be dropped into grok as-is, no adaptation needed.

## 4.2 Core features

- **Full-screen TUI**: mouse interaction, pane layouts, inline diff viewer.
- **Plan Mode**: write tools are disabled wholesale until the plan is approved. See the plan first, then let it act.
- **Subagents for parallel subtasks**: configurable sub-models and concurrency, with worktree integration. Each subagent gets its own git worktree — file-level isolation, merged back on completion.
- **skills / plugins / hooks / MCP / marketplace**: the `.grok/skills` directory hosts extensions, with a mechanism isomorphic to Claude Code's skills.
- **Zero-config Claude Code ecosystem compatibility**: besides `AGENTS.md`, it reads `CLAUDE.md` and the `.claude/` directory directly — skills, agents, MCP configs, hooks, and rules, all taken as-is.
- **Headless mode**: `grok -p` offers plain / json / streaming-json output, built for CI and scripts.
- **ACP implementation**: `grok agent stdio` speaks the Agent Client Protocol, embeddable in Zed / JetBrains and other IDEs.
- **Stateful sessions**: `-s` (save), `-r` (resume), `-c` (continue); plus a sandbox mechanism.

## 4.3 Source-level anatomy

### Repo layout (core crates under crates/codegen)

```
xai-grok-agent          agent 定义 / 构建 / AGENTS.md 发现
xai-grok-shell          agent 主实现（agent/、session/）
xai-grok-sampler        模型流式客户端
xai-grok-tools          工具实现
xai-grok-workspace      工作区 / 权限
xai-grok-sandbox        沙箱
xai-fast-worktree       CoW worktree 隔离
xai-grok-mcp、xai-grok-memory、xai-grok-hooks、xai-grok-subagent-resolution
xai-grok-pager + pager-bin   TUI 与二进制入口
crates/common/          xai-tool-runtime、xai-tool-types
```

### Entry point & agent loop

Entry point `xai-grok-pager-bin/src/main.rs:1822 fn main` → `run_stdio_agent` (`xai-grok-shell/src/agent/app.rs:277`, the ACP protocol subprocess). The session event loop is `run_session` (`session/acp_session_impl/run_loop.rs:120`), whose body is a `tokio::select!` (:259); a `SessionCommand::Prompt` (:597) → `handle_prompt` (`turn.rs:241`) enters the turn loop at `turn.rs:1993`:

```rust
loop {
    let request = self.chat_state_handle.build_request(
        effective_tools, memory_reminder, self.memory.is_enabled(), ...)  // 上下文拼接
        .await.expect("chat state actor should be alive");
    let (response, latency) = match self.run_turn_via_sampler(request.clone()).await { ... };
    // ...
    let execute_tool_calls_result = self.execute_tool_calls(tool_call_responses).await;  // 工具执行
}
```

```mermaid
flowchart TD
    A["SessionCommand::Prompt<br/>run_loop.rs:597"] --> B["run_session<br/>tokio::select! event loop<br/>run_loop.rs:120"]
    B --> C["handle_prompt<br/>turn.rs:241"]
    C --> D["Turn loop<br/>turn.rs:1993"]
    D --> E["Assemble context<br/>chat_state_handle.build_request<br/>turn.rs:2129"]
    E --> F["Model call<br/>run_turn_via_sampler<br/>sampler_turn.rs:1142"]
    F --> G{"More tool calls?"}
    G -->|"No"| H["TurnOutcome → client output"]
    G -->|"Yes"| I["execute_tool_calls<br/>tool_calls.rs:355"]
    I --> J["prepare_tool_call<br/>:895"]
    J --> K1["plan gate :1049"]
    J --> K2["pre_tool_use hooks :1102"]
    J --> K3["permissions :1246"]
    K1 --> L["dispatch_tool → call_tool<br/>tool_dispatch.rs:14 → workspace_ops.rs:1522"]
    K2 --> L
    K3 --> L
    L --> M["Tool::run<br/>e.g. search_replace/mod.rs:879"]
    M --> D
    H --> N["Stream output to client"]
```

Model calls go through `run_turn_via_sampler` (sampler_turn.rs:1142) → `SamplerHandle::submit_and_collect` (sampler/src/handle.rs:113; SSE stream — client.rs dispatches `conversation_stream` by ApiBackend).

### Tool system

No macros — plain trait declarations: `xai_tool_runtime::Tool` (crates/common/xai-tool-runtime/src/tool.rs:36), implemented by e.g. `grok_build/search_replace/mod.rs:852 impl Tool for SearchReplaceTool` (`id()` / `description()` / `capabilities()` / `async fn run`). Execution chain: `tool_calls.rs:355 execute_tool_calls` → :403 `execute_tool_calls_batch` → :895 `prepare_tool_call` (parsing / plan gate / hooks / permissions) → `tool_dispatch.rs:14 dispatch_tool` → `workspace_ops.rs:1522 call_tool` in xai-grok-workspace.

Core tools live in `xai-grok-tools/src/implementations/grok_build/`: `bash` (pty sessions), `read_file`, `grep`, `search_replace` (editing), `list_dir`, `web_search/web_fetch`; a codex / opencode-compatible toolset is also included.

### Permissions & Plan Mode

`PermissionMode` (xai-grok-agent/src/config.rs:984): `Default / AcceptEdits / Auto / DontAsk / BypassPermissions / Plan`. Permission decisions happen at `xai-grok-workspace/src/permission/manager.rs:933 request` → Decision; Auto mode = allowlist (`permission/auto_mode.rs:1103`) + an LLM classifier (`sampler_turn.rs:527 wire_permission_auto_llm_classifier`).

Plan Mode is a hard edit gate (`tool_calls.rs:237 plan_mode_edit_gate`):

```rust
if !tracker.is_active() { return PlanEditGate::Allow; }
match access_kind {
    AccessKind::Edit(path) if !tracker.should_auto_approve_edit(Path::new(path)) =>
        PlanEditGate::RejectNonPlanFile, ...
```

Leaving plan mode requires approval: `request_plan_approval` (tool_calls.rs:1537) sends the client a `x.ai/exit_plan_mode` reverse extension request; plan state lives in `session/plan_mode.rs:52 PlanModeTracker`.

The sandbox is in the `xai-grok-sandbox` crate: `child_net.rs:62 build_namespace_lockdown_filter` (seccomp BPF), file denies (`deny/glob.rs`), network policy (`network_policy.rs` site allow/deny lists), and it detects whether it is already inside bwrap.

### Sessions & state

`ChannelChatPersistence` in `session/chat_persistence.rs` writes every `ConversationItem` to `~/.grok/sessions/<id>/*.jsonl` through a channel (`JsonlStorageAdapter`, persistence.rs:17/402), and also archives to the cloud (`session_registry_client`, carrying `restorable_turn_number`); memory lives in SQLite (xai-grok-memory/storage.rs:110 `index.sqlite`, MMR retrieval + dream consolidation). Resume: `session/worktree.rs:162 resume_session_in_worktree` — replay local JSONL or restore from the cloud.

### Signature mechanics: worktree & Claude Code compatibility

**CoW worktree**: the `xai-fast-worktree` crate (header comment in lib.rs: `git worktree add --no-checkout` + parallel CoW clone + BTRFS snapshot + SQLite metadata). Session-level worktrees come from `session/worktree.rs:35 create_worktree_for_resume`; subagent-level ones at `agent/subagent/handle_request.rs:302`:

```mermaid
flowchart LR
    A["Main session<br/>main worktree"] -->|"dispatch subtask"| B["WorktreeBuilder<br/>xai-fast-worktree"]
    B --> C["Subagent A<br/>own CoW worktree"]
    B --> D["Subagent B<br/>own CoW worktree"]
    B --> E["Subagent C<br/>own CoW worktree"]
    C -->|"reports diff when done"| F["acceptance + merge back into main worktree"]
    D -->|"reports diff when done"| F
    E -->|"reports diff when done"| F
    F --> A
```

```rust
let mut builder = xai_fast_worktree::WorktreeBuilder::new(&source_clone, &dest)
    .working_tree_mode(xai_fast_worktree::WorkingTreeMode::PreserveWorkingTree)
    .creation_mode(creation_mode)
    .worktree_kind(xai_fast_worktree::WorktreeKind::Subagent)...
```

**Claude Code compatibility**: `xai-grok-agent/src/prompt/agents_md.rs:150 read_agents_config_with_paths` walks up the git root chain discovering `AGENTS.md / CLAUDE.md / .claude/CLAUDE.md / .claude/agents|rules` (the filename table lives in `xai-grok-tools/src/types/compat.rs:401 agent_filenames`); it also reads permission config from `.claude/settings.json` (permission/claude_settings.rs) and `.mcp.json`.

### End-to-end code path

1. User input: `main` (pager-bin:1822) → `run_stdio_agent` (app.rs:277) → ACP `prompt` (acp_agent.rs:939) → `SessionCommand::Prompt` (run_loop.rs:597)
2. Session loop: `run_session` (run_loop.rs:120), `tokio::select!` (:259)
3. Turn loop: `handle_prompt` (turn.rs:241) → `loop` (turn.rs:1993)
4. Context assembly: `chat_state_handle.build_request` (turn.rs:2129); tool schemas: `prepare_tool_definitions` (sampler_turn.rs:128)
5. Model call: `run_turn_via_sampler` (sampler_turn.rs:1142) → `submit_and_collect` (sampler/handle.rs:113)
6. Tool execution: `execute_tool_calls` (tool_calls.rs:355) → `prepare_tool_call` (:895; plan gate :1049 / pre_tool_use hooks :1102 / permissions :1246) → `dispatch_tool` (tool_dispatch.rs:14) → `call_tool` (workspace_ops.rs:1522) → `Tool::run`
7. Results written back: tool results are written back to chat state as `ToolCallResult` → the loop keeps running until no tool calls remain → `TurnOutcome` → streamed to the client

### Key files

| Path | Responsibility |
|---|---|
| `crates/codegen/xai-grok-pager-bin/src/main.rs` | binary entry point |
| `crates/codegen/xai-grok-shell/src/agent/app.rs` | stdio / headless / leader startup |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/run_loop.rs` | session event loop |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs` | turn loop / handle_prompt |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs` | tool execution / plan gate / approvals |
| `crates/codegen/xai-grok-tools/src/implementations/grok_build/` | bash / grep / read / search_replace and other tools |
| `crates/codegen/xai-grok-workspace/src/permission/` | permission manager / auto-mode / classifier |
| `crates/codegen/xai-grok-sandbox/src` | seccomp / network / file sandbox |
| `crates/codegen/xai-fast-worktree/src` | CoW worktree isolation |
| `crates/codegen/xai-grok-agent/src/prompt/agents_md.rs` | AGENTS.md / CLAUDE.md discovery |
| `crates/codegen/xai-grok-shell/src/session/{worktree,persistence}.rs` | resume worktree / session persistence |
| `crates/codegen/xai-grok-sampler/src` | model streaming client |

## 4.4 What it is NOT for

- **External contributors**: the public tree is a read-only snapshot; developers who want to change the code can only fork. It is more of a showcase than a community project.
- **Windows users**: best-effort support; the main battlegrounds are macOS/Linux.
- **Users who want neither the xAI ecosystem nor a third-party model**: custom models (including Ollama) are supported, but the out-of-the-box experience is tied to a SuperGrok subscription.
- **Pure-CLI minimalists**: the full-screen TUI is both the selling point and the weight. The experience degrades in SSH sessions and weak terminals.

## 4.5 Quick start

```bash
# 安装：仓库 README 提供安装方式（macOS/Linux；构建需要 Rust 工具链 + protoc）
grok                                  # 交互式全屏 TUI
grok -p "找出所有 TODO"               # headless 单发
grok -p --json "列出当前分支结构"     # JSON 输出供脚本消费
grok agent stdio                      # ACP 模式，供 IDE 接入
grok -r                               # 恢复上次会话
```

## 4.6 Takeaways

grok-build proves the terminal agent's interface can go much further — the full-screen TUI makes it almost an "IDE inside the terminal." But for this book, its more important contribution is the compatibility strategy: instead of reinventing the wheel, it swallows the entire Claude Code ecosystem file format. Two things in the source are worth noting. First, the plan gate is written at the very front of the tool execution chain (`plan_mode_edit_gate`) — edit-class access is denied at the source, not left to the model's self-discipline. Second, CoW worktree (xai-fast-worktree) turns "subagent isolation" into proper infrastructure, BTRFS snapshots and all. Once the first mover's file formats become the de facto standard, the latecomer's optimal move is compatibility, not inventing an eighth directory structure.

<div class="chap-meta">
<b>Next chapter</b>Chapter 5 · opencode — terminal TUI + desktop app, an open-source Claude Code alternative built on a client/server architecture
</div>
