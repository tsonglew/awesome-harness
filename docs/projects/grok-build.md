# 第四章 · grok-build（xAI）

> xAI 开源的终端编码 agent harness：全屏、鼠标交互的 TUI，可以交互运行、headless 运行，或经 ACP 嵌入 IDE。它是第一家把完整 harness 全量开源的头部厂商，TUI、运行时、工具、沙箱、扩展系统全部公开。

<div class="chap-meta">
<b>仓库</b> github.com/xai-org/grok-build · <b>作者</b> xAI · <b>语言</b> Rust · <b>许可证</b> Apache-2.0（公开树为只读快照，外部不接受 PR） · <b>stars</b> ≈ 24.2k（2026-08） · <b>源码分析基线</b> commit ed6d543
</div>

## 4.1 项目概况

grok-build 于 2026 年 7 月开源，是 xAI 对终端编码 agent 的完整回答。与 codex 的朴素终端路线不同，它把 TUI 做到了全屏、鼠标可点、内联 diff 预览，在终端里做出了接近 IDE 的观感。它也是与 Claude Code 生态兼容最深的 harness：零配置读取 `CLAUDE.md`、`.claude/` 下的 skills/agents/MCPs/hooks/rules。这意味着 Claude Code 的存量资产可以直接搬进 grok 用，不用做任何适配。

## 4.2 核心功能

- **全屏 TUI**：鼠标交互、分栏布局、内联 diff 查看器。
- **Plan Mode**：计划批准之前整体禁用写工具。先看方案，再放行动手。
- **subagents 并行子任务**：支持配置子模型与并发，且带 worktree 集成。每个子代理一个 git worktree，文件级隔离、完成即合并。
- **skills / plugins / hooks / MCP / 市场**：`.grok/skills` 目录承载扩展，机制与 Claude Code 的 skills 同构。
- **零配置兼容 Claude Code 生态**：`AGENTS.md` 之外，还能直接读 `CLAUDE.md` 与 `.claude/` 目录，skills、agents、MCP 配置、hooks、rules 全部照单全收。
- **headless 模式**：`grok -p` 支持 plain / json / streaming-json 三种输出，专供 CI 与脚本消费。
- **ACP 实现**：`grok agent stdio` 走 Agent Client Protocol，可嵌入 Zed / JetBrains 等 IDE。
- **有状态会话**：`-s`（保存）、`-r`（恢复）、`-c`（继续）；另有沙箱机制。

## 4.3 源码解剖

### 目录结构（crates/codegen 下核心 crate）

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

### 入口与 Agent 循环

入口 `xai-grok-pager-bin/src/main.rs:1822 fn main` → `run_stdio_agent`（`xai-grok-shell/src/agent/app.rs:277`，ACP 协议子进程）。会话事件循环 `run_session`（`session/acp_session_impl/run_loop.rs:120`），主体是 `tokio::select!`（:259），收到 `SessionCommand::Prompt`（:597）→ `handle_prompt`（`turn.rs:241`）进入回合循环 `turn.rs:1993`：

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
    A["SessionCommand::Prompt<br/>run_loop.rs:597"] --> B["run_session<br/>tokio::select! 事件循环<br/>run_loop.rs:120"]
    B --> C["handle_prompt<br/>turn.rs:241"]
    C --> D["回合循环<br/>turn.rs:1993"]
    D --> E["拼上下文<br/>chat_state_handle.build_request<br/>turn.rs:2129"]
    E --> F["模型调用<br/>run_turn_via_sampler<br/>sampler_turn.rs:1142"]
    F --> G{"还有工具调用?"}
    G -->|"否"| H["TurnOutcome → 客户端输出"]
    G -->|"是"| I["execute_tool_calls<br/>tool_calls.rs:355"]
    I --> J["prepare_tool_call<br/>:895"]
    J --> K1["plan gate :1049"]
    J --> K2["pre_tool_use hooks :1102"]
    J --> K3["权限 :1246"]
    K1 --> L["dispatch_tool → call_tool<br/>tool_dispatch.rs:14 → workspace_ops.rs:1522"]
    K2 --> L
    K3 --> L
    L --> M["Tool::run<br/>如 search_replace/mod.rs:879"]
    M --> D
    H --> N["流式输出给客户端"]
```

模型调用 `run_turn_via_sampler`（sampler_turn.rs:1142）→ `SamplerHandle::submit_and_collect`（sampler/src/handle.rs:113，SSE 流，client.rs 按 ApiBackend 分派 `conversation_stream`）。

### 工具系统

不用宏，纯 trait 声明：`xai_tool_runtime::Tool`（crates/common/xai-tool-runtime/src/tool.rs:36），实现例 `grok_build/search_replace/mod.rs:852 impl Tool for SearchReplaceTool`（`id()` / `description()` / `capabilities()` / `async fn run`）。执行链：`tool_calls.rs:355 execute_tool_calls` → :403 `execute_tool_calls_batch` → :895 `prepare_tool_call`（解析 / plan gate / 钩子 / 权限）→ `tool_dispatch.rs:14 dispatch_tool` → `xai-grok-workspace` 的 `workspace_ops.rs:1522 call_tool`。

核心工具在 `xai-grok-tools/src/implementations/grok_build/`：`bash`（pty 会话）、`read_file`、`grep`、`search_replace`（编辑）、`list_dir`、`web_search/web_fetch`；另有与 codex / opencode 兼容的工具集。

### 权限与 Plan Mode

`PermissionMode`（xai-grok-agent/src/config.rs:984）：`Default / AcceptEdits / Auto / DontAsk / BypassPermissions / Plan`。权限判定在 `xai-grok-workspace/src/permission/manager.rs:933 request` → Decision；Auto 模式 = allowlist（`permission/auto_mode.rs:1103`）+ LLM 分类器（`sampler_turn.rs:527 wire_permission_auto_llm_classifier`）。

Plan Mode 是硬性的编辑闸门（`tool_calls.rs:237 plan_mode_edit_gate`）：

```rust
if !tracker.is_active() { return PlanEditGate::Allow; }
match access_kind {
    AccessKind::Edit(path) if !tracker.should_auto_approve_edit(Path::new(path)) =>
        PlanEditGate::RejectNonPlanFile, ...
```

退出计划模式需要审批：`request_plan_approval`（tool_calls.rs:1537）向客户端发 `x.ai/exit_plan_mode` 反向扩展请求；计划状态在 `session/plan_mode.rs:52 PlanModeTracker`。

沙箱在 `xai-grok-sandbox` crate：`child_net.rs:62 build_namespace_lockdown_filter`（seccomp BPF）、文件拒绝（`deny/glob.rs`）、网络策略（`network_policy.rs` 站点黑白名单），并检测是否已在 bwrap 内。

### 会话与状态

`session/chat_persistence.rs` 的 `ChannelChatPersistence` 把每条 `ConversationItem` 经 channel 写 `~/.grok/sessions/<id>/*.jsonl`（`JsonlStorageAdapter`，persistence.rs:17/402），还会归档云端（`session_registry_client`，带 `restorable_turn_number`）；记忆存 SQLite（xai-grok-memory/storage.rs:110 `index.sqlite`，MMR 检索 + dream 整理）。resume：`session/worktree.rs:162 resume_session_in_worktree`，本地 JSONL 重放或云端还原。

### 独特机制：worktree 与 Claude Code 兼容

**CoW worktree**：`xai-fast-worktree` crate（lib.rs 头注释：`git worktree add --no-checkout` + 并行 CoW 克隆 + BTRFS 快照 + SQLite 元数据）。会话级用 `session/worktree.rs:35 create_worktree_for_resume`；子代理级在 `agent/subagent/handle_request.rs:302`：

```mermaid
flowchart LR
    A["主会话<br/>主 worktree"] -->|"派发子任务"| B["WorktreeBuilder<br/>xai-fast-worktree"]
    B --> C["子代理 A<br/>独立 CoW worktree"]
    B --> D["子代理 B<br/>独立 CoW worktree"]
    B --> E["子代理 C<br/>独立 CoW worktree"]
    C -->|"完成后汇报 diff"| F["验收 + merge 回主 worktree"]
    D -->|"完成后汇报 diff"| F
    E -->|"完成后汇报 diff"| F
    F --> A
```

```rust
let mut builder = xai_fast_worktree::WorktreeBuilder::new(&source_clone, &dest)
    .working_tree_mode(xai_fast_worktree::WorkingTreeMode::PreserveWorkingTree)
    .creation_mode(creation_mode)
    .worktree_kind(xai_fast_worktree::WorktreeKind::Subagent)...
```

**Claude Code 兼容**：`xai-grok-agent/src/prompt/agents_md.rs:150 read_agents_config_with_paths` 沿 git 根链发现 `AGENTS.md / CLAUDE.md / .claude/CLAUDE.md / .claude/agents|rules`（文件名表在 `xai-grok-tools/src/types/compat.rs:401 agent_filenames`）；还读 `.claude/settings.json` 的权限配置（permission/claude_settings.rs）与 `.mcp.json`。

### 端到端代码路径

1. 用户输入：`main`（pager-bin:1822）→ `run_stdio_agent`（app.rs:277）→ ACP `prompt`（acp_agent.rs:939）→ `SessionCommand::Prompt`（run_loop.rs:597）
2. 会话循环：`run_session`（run_loop.rs:120）`tokio::select!`（:259）
3. 回合循环：`handle_prompt`（turn.rs:241）→ `loop`（turn.rs:1993）
4. 上下文拼接：`chat_state_handle.build_request`（turn.rs:2129）；工具 schema：`prepare_tool_definitions`（sampler_turn.rs:128）
5. 模型调用：`run_turn_via_sampler`（sampler_turn.rs:1142）→ `submit_and_collect`（sampler/handle.rs:113）
6. 工具执行：`execute_tool_calls`（tool_calls.rs:355）→ `prepare_tool_call`（:895，plan gate :1049 / pre_tool_use hooks :1102 / 权限 :1246）→ `dispatch_tool`（tool_dispatch.rs:14）→ `call_tool`（workspace_ops.rs:1522）→ `Tool::run`
7. 结果回传：工具结果作为 `ToolCallResult` 写回 chat state → 循环续跑直至无工具调用 → `TurnOutcome` → 客户端流式输出

### 关键文件表

| 路径 | 职责 |
|---|---|
| `crates/codegen/xai-grok-pager-bin/src/main.rs` | 二进制入口 |
| `crates/codegen/xai-grok-shell/src/agent/app.rs` | stdio / headless / leader 启动 |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/run_loop.rs` | 会话事件循环 |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/turn.rs` | 回合循环 / handle_prompt |
| `crates/codegen/xai-grok-shell/src/session/acp_session_impl/tool_calls.rs` | 工具执行 / plan gate / 审批 |
| `crates/codegen/xai-grok-tools/src/implementations/grok_build/` | bash / grep / read / search_replace 等工具 |
| `crates/codegen/xai-grok-workspace/src/permission/` | 权限管理器 / auto-mode / 分类器 |
| `crates/codegen/xai-grok-sandbox/src` | seccomp / 网络 / 文件沙箱 |
| `crates/codegen/xai-fast-worktree/src` | CoW worktree 隔离 |
| `crates/codegen/xai-grok-agent/src/prompt/agents_md.rs` | AGENTS.md / CLAUDE.md 发现 |
| `crates/codegen/xai-grok-shell/src/session/{worktree,persistence}.rs` | resume worktree / 会话落盘 |
| `crates/codegen/xai-grok-sampler/src` | 模型流式客户端 |

## 4.4 它不适合什么

- **不接受外部贡献**：公开树是只读快照，想改代码的开发者只能 fork。它更像展示品，而不是社区项目。
- **Windows 用户**：best-effort 支持，主战场是 macOS/Linux。
- **不想用 xAI 生态、也不愿配第三方模型的用户**：虽然支持自定义模型（含 Ollama），但开箱体验绑定 SuperGrok 订阅。
- **纯 CLI 极简主义者**：全屏 TUI 是它的卖点，也是它的重量。在 SSH 会话、弱终端里体验打折。

## 4.5 快速上手

```bash
# 安装：仓库 README 提供安装方式（macOS/Linux；构建需要 Rust 工具链 + protoc）
grok                                  # 交互式全屏 TUI
grok -p "找出所有 TODO"               # headless 单发
grok -p --json "列出当前分支结构"     # JSON 输出供脚本消费
grok agent stdio                      # ACP 模式，供 IDE 接入
grok -r                               # 恢复上次会话
```

## 4.6 本章小结

grok-build 证明终端 agent 的界面可以更激进，全屏 TUI 让它几乎是「终端里的 IDE」。但对本书来说，它更重要的贡献是兼容策略：不另起炉灶，而是把 Claude Code 的生态文件格式全部吃掉。源码里两处值得注意：一是 plan gate 写在工具执行链最前面（`plan_mode_edit_gate`），编辑类访问在源头被拒，不是靠模型自觉；二是 CoW worktree（xai-fast-worktree）把「子代理隔离」做成了正经基础设施，BTRFS 快照都上了。先发者的文件格式成了事实标准之后，后来者的最优解就是兼容，而不是发明第八种目录结构。

<div class="chap-meta">
<b>下一章</b>第五章 · opencode —— 终端 TUI + 桌面 App，client/server 架构的 Claude Code 开源平替
</div>
