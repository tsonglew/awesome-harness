# 第三章 · codex（OpenAI）

> OpenAI 的官方终端编码 agent，「跑在终端里的轻量编码代理」。它把安全做成了一门工程：沙箱、三级审批、全自动断网模式，从设计上就不允许 agent 在无人监督时乱来。

<div class="chap-meta">
<b>仓库</b> github.com/openai/codex · <b>作者</b> OpenAI · <b>语言</b> Rust 核心 + TypeScript 层 · <b>许可证</b> Apache-2.0 · <b>stars</b> ≈ 104k（2026-08） · <b>源码分析基线</b> commit 1fe6be9
</div>

## 3.1 项目概况

codex 于 2025 年 4 月随 GPT-5 一同发布，是 OpenAI 对「终端编码 agent」的官方回答。它不追求花哨的界面，一个朴素的终端会话，把全部功力用在控制力上：你能精确控制 agent 每一步能碰到什么、能改什么、在什么环境下跑。它也是目前唯一把「全自动 + 沙箱断网」作为一等模式的头部 harness。104k stars，终端 agent 里第一梯队。

## 3.2 核心功能

- **四种运行方式**：交互式会话、单次 prompt（`-p`）、静默模式（`-q`）、全自动模式（`--approval-mode full-auto`）。前三种服务人机协作，第四种服务放权跑批。
- **默认沙箱**：full-auto 模式下自动启用，断网并限制文件系统访问范围。agent 只能在自己的一亩三分地里干活，无法外联、无法越界。
- **三级审批模式**：`suggest`（只读，先出提案不改文件）→ `auto-edit`（允许修改文件）→ `full-auto`（全自动）。任务风险决定模式，而不是每一步都打断用户。
- **subagents 并行子任务**（multi-agent v2）：主代理可派生子代理并行处理子任务，子模型与并发度均可配置。代码审查、跨文件调研这类可并行任务收益最大。
- **MCP 客户端**：接入任意 MCP 工具服务器。
- **AGENTS.md 项目指令** + `~/.codex/config.toml` 全局配置：项目级规则（怎么跑测试、什么不能碰）与用户级偏好分离。
- **多模态输入**：可以直接贴截图，让 agent「看」着界面和报错去修。
- **线程历史**：会话分页、`--resume` 恢复、历史搜索。
- **`/import` 迁移**：从 Cursor、Claude Code 把设置与会话一键搬过来。

## 3.3 源码解剖

### 目录结构（codex-rs Rust 工作区）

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

### 入口与 Agent 循环

入口 `cli/src/main.rs:979 fn main()` → `run_interactive_tui`（:2368）。核心循环在 `core/src/session/turn.rs:150 run_turn`，结构是「循环里拼上下文 → 调模型 → 回收工具 future」：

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

整条循环画成图：

```mermaid
flowchart TD
    A["用户输入<br/>submit_user_input"] --> B["run_turn<br/>turn.rs:150"]
    B --> C["loop 开始<br/>turn.rs:272"]
    C --> D["拼上下文<br/>clone_history.for_prompt"]
    D --> E["模型调用<br/>run_sampling_request → client_session.stream"]
    E --> F{"流内事件"}
    F -->|"文本"| G["emit_streamed_assistant_text_delta<br/>TUI 渲染"]
    F -->|"FunctionCall"| H["handle_output_item_done<br/>压入 in_flight 队列"]
    H --> I["dispatch_tool_call<br/>router.rs:210"]
    I --> J["orchestrator.run<br/>审批 + 沙箱 + 执行"]
    J --> K["drain_in_flight 回收结果<br/>record_conversation_items"]
    K --> C
    G --> C
```

模型调用 `try_run_sampling_request`（turn.rs:2144）内 `client_session.stream(prompt, ...)`（:2184）走 Responses API（可 WebSocket）。流式返回的 `FunctionCall` 经 `handle_output_item_done` 变成 `tool_future` 压入 `in_flight.push_back(tool_future)`（turn.rs:2351），由 `drain_in_flight`（:2100）回收结果并 `record_conversation_items` 回写。**并行子代理的「并行」在代码里就藏在这里**：in_flight 队列允许多个工具 future 同时飞行。

### 工具系统

工具是 Rust 结构体实现 trait `CoreToolRuntime: ToolExecutor<ToolInvocation>`（`core/src/tools/registry.rs`），schema 用 `codex_tools::ToolSpec`（序列化成 Responses API 的 function / namespace / web_search 三类）。分发链：`router.rs:210 dispatch_tool_call_with_code_mode_result` → `orchestrator.rs:137 run`（审批 + 沙箱 + 重试编排）。

一个反直觉的事实：codex 没有独立内置的「读文件」工具，读文件走 MCP 的 filesystem 处理器，内置的只有 `tool_search`、`view_image` 与会话内工具（`request_permissions`、`plan`、`sleep`、`multi_agents`）。写文件走 `apply_patch`（`tools/runtimes/apply_patch.rs:226`，`codex_apply_patch::apply_patch`），执行命令走 `tools/runtimes/shell.rs:250 run` → `core/src/exec.rs:432 execute_exec_request`。

### 权限与沙箱：三级审批在代码里长什么样

三级审批 = `SandboxMode`（protocol/config_types.rs:86：`read-only` / `workspace-write` / `danger-full-access`）+ `AskForApproval`。判定在 `tools/sandboxing.rs:205 default_exec_approval_requirement`：

```rust
let needs_approval = match policy {
    AskForApproval::Never => false,
    AskForApproval::OnRequest | AskForApproval::Granular(_) =>
        matches!(file_system_sandbox_policy.kind, FileSystemSandboxKind::Restricted),
    AskForApproval::UnlessTrusted => true,
};
```

`orchestrator.rs` 依 `ExecApprovalRequirement::{Skip, Forbidden, NeedsApproval}` 分支；需要审批时 `approvals.rs:190 resolve_tool_approval` → `ApprovalReviewer::{User, Guardian}`（User 走 TUI 弹窗，Guardian 走自动 review）。整条决策链：

```mermaid
flowchart TD
    A["工具调用到来"] --> B{"SandboxMode<br/>protocol/config_types.rs:86"}
    B -->|"read-only"| C["suggest：只读诊断<br/>不落盘"]
    B -->|"workspace-write"| D{"AskForApproval 策略"}
    B -->|"danger-full-access"| E["full-auto<br/>沙箱断网执行"]
    D -->|"Never / UnlessTrusted"| F["直接执行"]
    D -->|"OnRequest"| G["resolve_tool_approval<br/>approvals.rs:190"]
    G --> H{"ApprovalReviewer"}
    H -->|"User"| I["TUI 弹窗问人"]
    H -->|"Guardian"| J["自动 review"]
    I --> K["执行或拒绝"]
    J --> K
    E --> L["network-proxy<br/>按 network policy 放行/拒绝"]
    L --> K
    F --> K
```

沙箱是平台级的（`sandboxing/src/manager.rs:35`）：`SandboxType::{None, MacosSeatbelt, LinuxSeccomp, WindowsRestrictedToken}`，对命令做 bwrap / seatbelt / 受限令牌变换。断网靠 `spawn.rs:20` 的 `CODEX_SANDBOX_NETWORK_DISABLED` 环境变量 + `network-proxy` crate（MITM / SOCKS5 代理按 network policy 放行或拒绝，`network_policy.rs:138 deny`）。「全自动断网」不是配置项，是进程环境 + 流量代理两层实现的。

### 会话与状态

JSONL rollout 为主、SQLite 为索引：`thread-store/` 存线程历史（`store.rs:124 read_thread_by_rollout_path`），`state/` 镜像元数据。resume 路径：TUI `app_server_session.rs:618 resume_thread` → `ClientRequest::ThreadResume` → `thread_manager.rs` 构造 `InitialHistory::Resumed`（:1661）→ `CodexThread` 从 rollout 重放。

### 子代理（multi-agent v2）的源码实相

子代理不是独立进程，而是**同进程里的独立 CodexThread**：模型调 `multi_agents::spawn_agent` 工具 → `handlers/multi_agents/spawn.rs:44 handle_spawn_agent` → `thread_manager.rs:807 start_thread` / :1607 spawn_thread。每个子代理自带 turn 循环，通过 `send_input` / `wait` / `close_agent` / `resume_agent` 这组 mailbox 工具与主代理通信；`session/multi_agents.rs:39 effective_multi_agent_mode` 按 `MultiAgentVersion::V2` 启用。另有 fork 子代理（`spawn_subagent`，thread_manager.rs:836）。

### 端到端代码路径

1. 用户输入：`cli/src/main.rs:979 main` → TUI 提交 → `CodexThread::submit_user_input...`（codex_thread.rs:285）→ `run_turn`（turn.rs:150）
2. 循环：turn.rs:272 `loop`，`capture_step_context` 取快照
3. 上下文拼接：`sess.clone_history().await.for_prompt(...)`（turn.rs:334）
4. 模型调用：`run_sampling_request`（turn.rs:1316）→ `try_run_sampling_request`（:2144）→ `client_session.stream`（:2184）
5. 工具执行：流内 `OutputItemDone` → `handle_output_item_done` → `dispatch_tool_call`（router.rs:210）→ `orchestrator.run`（orchestrator.rs:137）→ runtime `run`（shell.rs:250）→ `execute_exec_request`（exec.rs:432）
6. 结果回传：in_flight future 产出 `FunctionCallOutput` → `drain_in_flight`（:2100）`record_conversation_items`
7. 输出：`emit_streamed_assistant_text_delta`（turn.rs:1883）→ TUI 渲染

### 关键文件表

| 路径 | 职责 |
|---|---|
| `codex-rs/cli/src/main.rs` | CLI 入口、resume / fork 参数 |
| `codex-rs/core/src/session/turn.rs` | turn 循环 / 采样 / 工具编排 |
| `codex-rs/core/src/session/turn_context.rs` | approval / sandbox policy 访问 |
| `codex-rs/core/src/tools/orchestrator.rs` | 审批 + 沙箱 + 执行编排 |
| `codex-rs/core/src/tools/approvals.rs` | 审批决议（User / Guardian） |
| `codex-rs/core/src/tools/runtimes/{shell,apply_patch}.rs` | shell / 写文件运行时 |
| `codex-rs/core/src/exec.rs` | 本地进程执行 |
| `codex-rs/core/src/tools/handlers/multi_agents/` | 子代理 spawn / send_input / wait |
| `codex-rs/core/src/thread_manager.rs` | 线程生命周期 / resume |
| `codex-rs/sandboxing/src` | 平台沙箱变换 |
| `codex-rs/network-proxy/src` | 网络策略 / MITM 代理 |
| `codex-rs/thread-store`、`state` | JSONL + SQLite 会话存储 |

## 3.4 它不适合什么

- **没有 ChatGPT 订阅、也不想配第三方 key 的用户**：认证是硬门槛。虽然支持 API key 与兼容提供商，但主力路径是订阅。
- **重度 GUI 偏好者**：codex 是纯粹的终端工具，没有桌面版、没有可视化面板，看 diff 靠终端。
- **需要「模型自己决定什么时候问人」的场景**：codex 的哲学是人定模式。是你在开始时决定它有多自由，而不是它中途判断该不该请示。
- **复杂沙箱盲区**：断网沙箱对需要网络依赖构建的项目（拉包、调 API）需要额外配置放行，初上手有学习曲线。

## 3.5 快速上手

```bash
npm install -g @openai/codex   # 全局安装
codex login                    # ChatGPT 账号登录（或配置 API key）
codex                          # 交互式会话
codex -q "把 README 的表格转成 markdown"   # 单发模式
codex --approval-mode full-auto "修好所有失败的测试"  # 全自动 + 沙箱
codex --resume                 # 恢复上一次会话
```

## 3.6 本章小结

codex 值得学的地方在于约束本身成了卖点。别的 harness 比拼工具数量、界面炫不炫的时候，它在做「让不被信任的 agent 也能安全干活」：沙箱里断网运行，反而让 full-auto 模式敢被用上生产。源码里两处细节最有意思：一是「断网」是进程环境变量 + MITM 流量代理两层实现的，不是一句配置；二是并行子代理就是同进程的多个 CodexThread 用 mailbox 工具互发消息，没有额外的调度框架。如果你要理解「安全哲学如何塑造产品形态」，它是好样本。

<div class="chap-meta">
<b>下一章</b>第四章 · grok-build —— xAI 的全屏 TUI harness，Rust 全栈 + Claude Code 生态零配置兼容
</div>
