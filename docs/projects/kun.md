# 第十一章 · Kun（KunAgent）

> 本地优先的 AI agent 工作台，编码、写作、设计、研究、自动化，放进同一个产品。它的口号是「不是另一个只会给出答案的聊天框」，武器是工作流：Agent Graph 让 Lead Agent 建依赖图、委派受限子代理、验收后接力。

<div class="chap-meta">
<b>仓库</b> github.com/KunAgent/Kun · <b>作者</b> KunAgent 组织（主页 kun-agent.com） · <b>语言</b> TypeScript（Node 22.19+） · <b>许可证</b> PolyForm Noncommercial · <b>stars</b> ≈ 5.7k（2026-08） · <b>源码分析基线</b> commit 9db7d4f
</div>

## 11.1 项目概况

Kun 是「工作台式」的极致形态：GUI 与 TUI 双端，共享同一个本地运行时（`kun serve`）。它关心的不是「单次对话能改多少文件」，而是「一个复杂任务如何被组织成可观察、可干预、可交接的流程」。它常被误传为 opencode 旗下的组件（本书前言已勘误），实际上它是独立组织 KunAgent 的产品，与 opencode 无隶属关系。PolyForm Noncommercial 许可证意味着个人使用自由、商业使用受限。

## 11.2 核心功能

- **Direct 模式 + 实验性 Agent Graph**：Direct 是常规直聊；Agent Graph 则让 Lead Agent 把任务拆成依赖图，节点间有依赖关系，委派受限子代理执行，验收一个再接力下一个；子代理权限只减不增（委派不扩大权限）。
- **规范化工作流**：澄清 → 设计 → 计划 → 编码 → 评审 → 交付。源码里它不是一个字面的六步管线，而是一组内置子代理档案（见 11.3），按需组合。
- **长期目标**：任务级「目标」跨会话保持，配合上下文压缩，长项目不丢方向。
- **fork、后台 shell、任务控制**：会话可 fork；shell 任务后台运行；图任务可暂停 / 恢复 / 重试 / 停止。流程是可控的。
- **扩展体系**：MCP、Skills、Hooks、`.kunx` 扩展包；定时任务（Schedules）与可视化 Loops，让 agent 按计划自动跑。
- **安全**：沙箱、工具审批、敏感操作确认。

## 11.3 源码解剖

### 目录结构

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

### 入口与「GUI + TUI 共用运行时」

`kun serve` 的入口在 `kun/src/cli/serve-entry.ts` 的 `serveMain()` → `startKunServe`（`server/runtime-factory.ts:3329`）→ `node-http-server.ts`（`createServer` + `listen(port)`），路由是自研 `Router`（`server/router.ts`，支持 `:param` 匹配），SSE 在 `server/sse.ts`。

GUI 和 TUI 确实只是两个 HTTP/SSE 客户端：

```mermaid
flowchart TB
    subgraph GUI["桌面 GUI（Electron）"]
        G1["kun-process-controller.ts<br/>拉起/守护 kun 子进程"]
        G2["kun-adapter.ts<br/>baseUrl + 鉴权头"]
        G3["runtime-sse-ipc.ts<br/>SSE → renderer"]
    end
    subgraph TUI["终端 TUI"]
        T1["resolveTuiConnection<br/>tui/client.ts"]
        T2["ensureSharedRuntime<br/>KUN_RUNTIME_LAUNCH_MODE=shared"]
    end
    G2 --> SRV["kun serve 本地运行时<br/>HTTP + SSE"]
    T1 --> SRV
    SRV --> RT["自研 Router :param 匹配<br/>server/routes/*.ts"]
    RT --> LOOP["AgentLoop.runTurnOwned<br/>loop/agent-loop.ts"]
    RT --> GRAPH["GraphScheduler<br/>graph/graph-scheduler.ts"]
    LOOP --> EVT["server/sse.ts 事件流"]
    GRAPH --> EVT
    EVT --> G3
    EVT --> T3["tui/sse.ts"]
```

### Agent Graph 的实现

核心是 `kun/src/graph/graph-scheduler.ts` 的 `GraphScheduler`（5 秒 tick 驱动），配 `graph-reducer.ts` 的纯状态机（`RUN_TRANSITIONS` / `NODE_TRANSITIONS` / `ATTEMPT_TRANSITIONS` 约束状态转移）——Graph 是事件溯源式的，每一步转移都受状态机约束。

拆图与委派：`graph-intent-compiler.ts` 把 plan 编译成带 `acceptanceCriteria`（验收标准）、`readScopes`/`writeScopes`（读写范围）的任务；`graph-core.ts` 定义委派决策（`reviewerKind: z.enum(['deterministic','peer','lead','human'])`）；`graph-supervisor.ts` 是 lead 监督；`delegation/delegation-runtime.ts` 是委派执行。

「权限只减不增」在代码里是明确写出来的（delegation-runtime.ts:218）：

```ts
// Parent tool/provider/memory boundary; profile permissions may only narrow it
```

每个子代理启动前生成 `ChildSecuritySnapshot`（allowedTools / blockedTools / allowedReadPaths 等 zod 结构），在父边界之内收窄。「验收后接力」就是节点状态机 `submitted → reviewing → accepted` 的转移。整条委派链：

```mermaid
flowchart TD
    A["GraphScheduler<br/>graph-scheduler.ts<br/>5s tick"] --> B["graph-reducer.ts 状态机<br/>RUN / NODE / ATTEMPT 转移"]
    B --> C["graph-intent-compiler.ts<br/>plan → 任务（acceptanceCriteria + readScopes/writeScopes）"]
    C --> D["委派子代理<br/>delegation-runtime.ts"]
    D --> E["ChildSecuritySnapshot<br/>权限在父边界内收窄"]
    E --> F["子代理执行<br/>child-agent-executor.ts"]
    F --> G{"验收 reviewerKind"}
    G -->|"deterministic / peer / lead / human"| H["submitted → reviewing → accepted"]
    H -->|"验收通过"| I["接力下一个节点"]
    H -->|"验收失败"| J["重试 / 重派"]
    J --> D
    I --> B
```

### 六步工作流的真实形态

「Clarify → 设计 → 计划 → 编码 → 评审 → 交付」在源码里不是一个字面管线，而是一组内置子代理档案：`delegation/builtin-agent-catalog.ts` 里有 `idea-refine`（澄清）、`planning-and-task-breakdown`（计划）、`component-designer` / `api-and-interface-design`（设计）、`incremental-implementation`（编码）、`code-review-and-quality` / `code-reviewer`（评审）、`shipping-and-launch`（交付），系统提示词来自 `delegation/workflow-subagent-profiles.ts`。工作流 = 把这些子代理按任务需求组合。

`/plan` 是 TUI 斜杠命令（`tui/commands.ts`，`{ id: 'plan', title: 'Enter Plan mode', slash: 'plan' }`）+ `loop/plan-mode.ts`；`/review` 没有 TUI 斜杠命令，走 HTTP 路由 `server/routes/review.ts` 的 `startReview`（构造 `reviewTargetPrompt` 后走普通 turn）。

### 会话与状态

持久化：`adapters/file/file-thread-store.ts`（FileThreadStore）+ `hybrid/hybrid-thread-store.ts`；上下文压缩：`loop/context-compactor.ts` + `loop/history-compaction-service.ts`；fork：`server/routes/threads.ts` 的 `forkThread`（:306），TUI 侧 `/fork` `/compact` 命令在 `tui/commands.ts:86-88`。

### 端到端代码路径

1. `kun/src/tui/user-input.ts` → `tui/controller.ts` → `tui/client.ts` `request('/v1/threads/:id/turns')`
2. `server/routes/turns.ts` `startTurn` → `services/turn-service.ts`
3. 普通循环：`loop/agent-loop.ts` `AgentLoop.runTurnOwned` → `loop/model-round-engine.ts` → `loop/tool-call-dispatcher.ts` → `loop/tool-execution-service.ts`
4. Graph 模式：`server/graph-runtime-bootstrap.ts` → `graph/graph-scheduler.ts` `tick()` → `graph-attempt-scheduler.ts` → `delegation/delegation-runtime.ts` → `delegation/child-agent-executor.ts`
5. 输出：`server/sse.ts` / `server/thread-event-stream-registry.ts` → GUI 的 `runtime-sse-ipc.ts` → renderer，或 TUI 的 `tui/sse.ts`

### 关键文件表

| 路径 | 职责 |
|---|---|
| `kun/src/cli/serve-entry.ts` | `kun serve` 入口，KUN_READY 握手 |
| `kun/src/server/runtime-factory.ts` | `startKunServe`，组装运行时 |
| `kun/src/server/routes/turns.ts` | turn 启动 / steer / compact 路由 |
| `kun/src/graph/graph-scheduler.ts` | Agent Graph 调度器 |
| `kun/src/graph/graph-reducer.ts` | run / node / attempt 状态机 |
| `kun/src/delegation/delegation-runtime.ts` | 子代理委派 + 权限收敛快照 |
| `kun/src/delegation/builtin-agent-catalog.ts` | 六步工作流的子代理档案 |
| `kun/src/loop/agent-loop.ts` | 主 agent 循环 |
| `src/main/runtime/kun-process-controller.ts` | GUI 拉起 / 守护 kun 进程 |
| `src/main/runtime-sse-ipc.ts` | SSE → renderer IPC 代理 |

## 11.4 它不适合什么

- **商业团队**：PolyForm Noncommercial 许可限制商业使用，需要评估授权。
- **追求「一句话出活」的用户**：工作流子代理 + 图委派的组织成本对琐碎小任务偏重。
- **单文件快速编辑场景**：它更适合「任务」级别的颗粒度，而不是「帮我改个变量名」。
- **与 multica（下一章）的区别**：Kun 的图委派发生在一个 harness 内部（同一个运行时、同一套权限体系）；multica 的编排发生在多个独立 agent CLI 之间。一个是公司里的团队分工，一个是跨公司外包。

## 11.5 快速上手

```bash
# 桌面版：官网/仓库下载；TUI：kun serve + kun 命令行（Node 22.19+）
# 配置模型 → 新建任务 → 选 Direct 或 Agent Graph 模式
```

## 11.6 本章小结

Kun 是全书中把「任务组织」设计得最认真的一个：Agent Graph 把多步任务的调度从模型的黑盒决策变成了可见的依赖图，人可以看、可以干预、可以逐节点验收。源码里最值得抄的是两个点：委派权限收敛是显式的（`ChildSecuritySnapshot` + 「only narrow it」的注释），验收标准是编译进任务里的（`acceptanceCriteria`）。GUI + TUI 共享运行时（`kun serve`）的架构也提示了桌面派的下一个形态：界面只是客户端，agent 是服务。它和 multica 一起，把「单 agent 循环」这个基本单元往「组织化」的方向推了一步。

<div class="chap-meta">
<b>下一章</b>第四篇 · 编排平台派 —— 第十二章 multica：把 agent 变成队友
</div>
