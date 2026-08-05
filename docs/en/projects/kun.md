# Ch.11 · Kun (KunAgent)

> A local-first AI agent workbench that folds coding, writing, design, research, and automation into a single product. Its motto: "not another chat box that just hands you answers." Its weapon of choice is workflows: Agent Graph lets a Lead Agent build a dependency graph, delegate to restricted subagents, and take over node by node after each acceptance.

<div class="chap-meta">
<b>Repo</b> github.com/KunAgent/Kun · <b>Author</b> KunAgent organization (site kun-agent.com) · <b>Language</b> TypeScript (Node 22.19+) · <b>License</b> PolyForm Noncommercial · <b>stars</b> ≈ 5.7k (2026-08) · <b>Source analysis baseline</b> commit 9db7d4f
</div>

## 11.1 Overview

Kun is the desktop-workbench archetype taken to its extreme: GUI and TUI, two front ends sharing one local runtime (`kun serve`). What it cares about is not "how many files a single conversation can change" but "how a complex task can be organized into a process that is observable, steerable, and handoff-able." It is often rumored to be a component of opencode (the preface of this book corrects that); in fact it is a product of the independent KunAgent organization, with no affiliation to opencode. The PolyForm Noncommercial license means free personal use, restricted commercial use.

## 11.2 Core Features

- **Direct mode + experimental Agent Graph**: Direct is ordinary chat; Agent Graph instead has a Lead Agent break a task into a dependency graph, with dependencies between nodes, delegating each node to a restricted subagent — accepting one before handing off to the next. Subagent permissions only shrink, never grow (delegation does not expand permissions).
- **A normalized workflow**: Clarify → Design → Plan → Code → Review → Ship. In the source this is not a literal six-stage pipeline but a set of built-in subagent profiles (see 11.3), composed on demand.
- **Long-horizon goals**: task-level "goals" persist across sessions, paired with context compaction, so long projects never lose the thread.
- **Fork, background shells, task control**: sessions can be forked; shell tasks run in the background; graph tasks can be paused / resumed / retried / stopped. The process stays controllable.
- **Extensibility**: MCP, Skills, Hooks, `.kunx` extension packs; Schedules and visual Loops let agents run on a plan automatically.
- **Safety**: sandbox, tool approvals, confirmation for sensitive operations.

## 11.3 Source-Level Anatomy

### Repo Layout

```
kun/                          独立本地运行时包（"Kun local HTTP/SSE agent runtime"）
  cli/                        kun serve 入口、TUI 命令
  server/                     自研 HTTP 服务器（router/sse/routes）
  graph/                      Agent Graph：调度器、状态机、验收
  delegation/                 子代理委派、权限收敛、内置 agent 档案
  loop/                       agent 循环、工具调用分发、上下文压缩
  tui/                        TUI 客户端
  adapters/                   会话持久化（file / hybrid）
src/main/                     Electron 主进程（拉起 kun 子进程、IPC、SSE 代理）
src/renderer/ + src/shared/   GUI 渲染层与共享类型
packages/                     扩展 SDK
```

### Entry Point & the "GUI + TUI Shared Runtime"

`kun serve` starts in `kun/src/cli/serve-entry.ts` at `serveMain()` → `startKunServe` (`server/runtime-factory.ts:3329`) → `node-http-server.ts` (`createServer` + `listen(port)`); routing is a hand-rolled `Router` (`server/router.ts`, with `:param` matching), and SSE lives in `server/sse.ts`.

The GUI and the TUI really are just two HTTP/SSE clients:

```mermaid
flowchart TB
    subgraph GUI["Desktop GUI (Electron)"]
        G1["kun-process-controller.ts<br/>spawns/supervises the kun child process"]
        G2["kun-adapter.ts<br/>baseUrl + auth headers"]
        G3["runtime-sse-ipc.ts<br/>SSE → renderer"]
    end
    subgraph TUI["Terminal TUI"]
        T1["resolveTuiConnection<br/>tui/client.ts"]
        T2["ensureSharedRuntime<br/>KUN_RUNTIME_LAUNCH_MODE=shared"]
    end
    G2 --> SRV["kun serve local runtime<br/>HTTP + SSE"]
    T1 --> SRV
    SRV --> RT["custom Router :param matching<br/>server/routes/*.ts"]
    RT --> LOOP["AgentLoop.runTurnOwned<br/>loop/agent-loop.ts"]
    RT --> GRAPH["GraphScheduler<br/>graph/graph-scheduler.ts"]
    LOOP --> EVT["server/sse.ts event stream"]
    GRAPH --> EVT
    EVT --> G3
    EVT --> T3["tui/sse.ts"]
```

### How Agent Graph Works

The core is `GraphScheduler` in `kun/src/graph/graph-scheduler.ts` (driven by a 5-second tick), paired with the pure state machine in `graph-reducer.ts` (`RUN_TRANSITIONS` / `NODE_TRANSITIONS` / `ATTEMPT_TRANSITIONS` constrain every state transition) — the Graph is event-sourced, and every step of movement is bound by the state machine.

Decomposition and delegation: `graph-intent-compiler.ts` compiles a plan into tasks carrying `acceptanceCriteria` (acceptance criteria) and `readScopes`/`writeScopes` (read/write scopes); `graph-core.ts` defines the delegation decision (`reviewerKind: z.enum(['deterministic','peer','lead','human'])`); `graph-supervisor.ts` is the lead supervisor; `delegation/delegation-runtime.ts` executes delegation.

"Permissions only shrink" is written out explicitly in the code (delegation-runtime.ts:218):

```ts
// Parent tool/provider/memory boundary; profile permissions may only narrow it
```

Before each subagent starts, a `ChildSecuritySnapshot` is generated (allowedTools / blockedTools / allowedReadPaths and other zod structures), narrowed within the parent boundary. "Accept, then hand off" is just the node state machine transition `submitted → reviewing → accepted`. The full delegation chain:

```mermaid
flowchart TD
    A["GraphScheduler<br/>graph-scheduler.ts<br/>5s tick"] --> B["graph-reducer.ts state machine<br/>RUN / NODE / ATTEMPT transitions"]
    B --> C["graph-intent-compiler.ts<br/>plan → tasks (acceptanceCriteria + readScopes/writeScopes)"]
    C --> D["delegate subagent<br/>delegation-runtime.ts"]
    D --> E["ChildSecuritySnapshot<br/>permissions narrowed within parent boundary"]
    E --> F["subagent execution<br/>child-agent-executor.ts"]
    F --> G{"acceptance reviewerKind"}
    G -->|"deterministic / peer / lead / human"| H["submitted → reviewing → accepted"]
    H -->|"accepted"| I["hand off to next node"]
    H -->|"rejected"| J["retry / re-delegate"]
    J --> D
    I --> B
```

### The Six-Step Workflow's Real Form

"Clarify → Design → Plan → Code → Review → Ship" is not a literal pipeline in the source; it is a set of built-in subagent profiles: `delegation/builtin-agent-catalog.ts` holds `idea-refine` (clarify), `planning-and-task-breakdown` (plan), `component-designer` / `api-and-interface-design` (design), `incremental-implementation` (code), `code-review-and-quality` / `code-reviewer` (review), and `shipping-and-launch` (ship), with system prompts in `delegation/workflow-subagent-profiles.ts`. A workflow = composing these subagents for the task at hand.

`/plan` is a TUI slash command (`tui/commands.ts`, `{ id: 'plan', title: 'Enter Plan mode', slash: 'plan' }`) plus `loop/plan-mode.ts`; `/review` has no TUI slash command — it goes through the HTTP route `startReview` in `server/routes/review.ts` (builds a `reviewTargetPrompt`, then runs an ordinary turn).

### Sessions & State

Persistence: `adapters/file/file-thread-store.ts` (FileThreadStore) + `hybrid/hybrid-thread-store.ts`; context compaction: `loop/context-compactor.ts` + `loop/history-compaction-service.ts`; fork: `forkThread` in `server/routes/threads.ts` (:306); the TUI side exposes `/fork` and `/compact` commands in `tui/commands.ts:86-88`.

### End-to-End Code Path

1. `kun/src/tui/user-input.ts` → `tui/controller.ts` → `tui/client.ts` `request('/v1/threads/:id/turns')`
2. `server/routes/turns.ts` `startTurn` → `services/turn-service.ts`
3. Ordinary loop: `loop/agent-loop.ts` `AgentLoop.runTurnOwned` → `loop/model-round-engine.ts` → `loop/tool-call-dispatcher.ts` → `loop/tool-execution-service.ts`
4. Graph mode: `server/graph-runtime-bootstrap.ts` → `graph/graph-scheduler.ts` `tick()` → `graph-attempt-scheduler.ts` → `delegation/delegation-runtime.ts` → `delegation/child-agent-executor.ts`
5. Output: `server/sse.ts` / `server/thread-event-stream-registry.ts` → the GUI's `runtime-sse-ipc.ts` → renderer, or the TUI's `tui/sse.ts`

### Key Files

| Path | Responsibility |
|---|---|
| `kun/src/cli/serve-entry.ts` | `kun serve` entry point, KUN_READY handshake |
| `kun/src/server/runtime-factory.ts` | `startKunServe`, assembles the runtime |
| `kun/src/server/routes/turns.ts` | turn start / steer / compact routes |
| `kun/src/graph/graph-scheduler.ts` | Agent Graph scheduler |
| `kun/src/graph/graph-reducer.ts` | run / node / attempt state machine |
| `kun/src/delegation/delegation-runtime.ts` | subagent delegation + permission-narrowing snapshots |
| `kun/src/delegation/builtin-agent-catalog.ts` | subagent profiles for the six-step workflow |
| `kun/src/loop/agent-loop.ts` | main agent loop |
| `src/main/runtime/kun-process-controller.ts` | GUI spawns / supervises the kun process |
| `src/main/runtime-sse-ipc.ts` | SSE → renderer IPC proxy |

## 11.4 What It Is NOT For

- **Commercial teams**: the PolyForm Noncommercial license restricts commercial use; licensing needs evaluation.
- **Users who want "one sentence, one result"**: the organizational overhead of workflow subagents plus graph delegation is heavy for trivial little tasks.
- **Quick single-file edits**: it is built for task-level granularity, not "change this variable name for me."
- **The difference from multica (next chapter)**: Kun's graph delegation happens inside one harness (one runtime, one permission system); multica's orchestration happens across multiple independent agent CLIs. One is a team dividing labor inside a company; the other is outsourcing across companies.

## 11.5 Quick Start

```bash
# 桌面版：官网/仓库下载；TUI：kun serve + kun 命令行（Node 22.19+）
# 配置模型 → 新建任务 → 选 Direct 或 Agent Graph 模式
```

## 11.6 Takeaways

Kun is the book's most serious design effort around "task organization": Agent Graph turns the scheduling of multi-step tasks from a black-box model decision into a visible dependency graph — humans can watch it, intervene, and accept node by node. Two things in the source are worth copying: delegation permission-narrowing is explicit (`ChildSecuritySnapshot` plus the "only narrow it" comment), and acceptance criteria are compiled into the task itself (`acceptanceCriteria`). The GUI + TUI shared-runtime (`kun serve`) architecture also points to the next shape of the desktop school: the interface is just a client, and the agent is the service. Together with multica, it pushes the basic unit of the "single-agent loop" one step toward "organization."

<div class="chap-meta">
<b>Next</b> Part 4 · The Orchestration-Platform School — Ch.12 multica: turning agents into teammates
</div>
