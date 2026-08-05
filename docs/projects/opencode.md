# 第五章 · opencode（SST）

> 开源的终端 AI 编码 agent，Claude Code 的供应商中立平替。它的杀手锏是 client/server 架构：一个本地 server 管 AI、文件与状态，TUI、桌面 App、浏览器、IDE 都能连上它。

<div class="chap-meta">
<b>仓库</b> github.com/sst/opencode（现归属 anomalyco/opencode） · <b>作者</b> SST / Anomaly 团队（最早为 opencode-ai） · <b>语言</b> TypeScript（Go→TS 迁移已完成） · <b>许可证</b> MIT · <b>stars</b> ≈ 190k（2026-08） · <b>源码分析基线</b> commit 2f17fc9
</div>

## 5.1 项目概况

opencode 是开源社区「不想被单一厂商绑定的 Claude Code 替代品」浪潮里跑得最快的一个，也是本书收录项目中 star 最多的。起点是一个 Go 写的终端 agent，如今长成一个运行时加多端界面的家族：TUI、桌面 App（beta）、Web 界面，以及经 ACP 协议接入的 IDE 客户端。支撑这种多端形态的，是它从一开始就坚持的 client/server 架构。

## 5.2 核心功能

- **client/server 架构**：本地 server 负责模型调用、文件操作与状态管理；多个客户端（TUI、桌面、Web、IDE）可同时连到同一个 server。这是它与「单进程 CLI」类 harness 的根本分野。
- **终端 TUI + 桌面 App（beta）**：macOS / Windows / Linux；TUI 为 vim 风格键位，桌面 App 面向图形界面用户。
- **内置 build / plan 双 agent**：Tab 键切换；plan 模式只读，执行 bash 需单独授权；另有 `@general` 子 agent 处理通用任务。
- **MCP 一等公民**：stdio / SSE / Streamable HTTP 三种传输、OAuth 认证、allow / deny 权限控制；配置 schema 兼容 Claude Code 的 `mcpServers`，迁过来零改动。
- **SQLite 会话持久化**：支持 resume / retry / revert（回滚到历史会话点）与 export / import。会话是可搬迁的资产。
- **LSP 集成**：40+ 语言的智能感知，跳转定义、符号搜索类操作走语言服务而不是纯文本。
- **headless 模式**：`opencode run` 无头执行，供 CI / 脚本调用。
- **75+ 模型提供商**：Anthropic、OpenAI、Google、Bedrock，以及 Ollama / LM Studio / vLLM 等本地模型，通过 openai-compatible 协议全兼容。

## 5.3 源码解剖

### 目录结构（Go→TS 迁移已完成，全仓 0 个 Go 文件）

```
packages/opencode/            新引擎：server/session/tool/permission/agent 全部在此
packages/core/                SQLite 数据库 + V1 session
packages/server/              旧 server，现被新 server 当中间件库引用（cors/location/pty）
packages/llm/                 provider 包装
packages/sdk/                 openapi 生成的客户端
packages/tui/、packages/app/、packages/web/、packages/cli/   界面与命令壳
```

### 入口与 Agent 循环

CLI 入口 `packages/cli/src/index.ts:1`；TUI 走 `packages/opencode/src/cli/cmd/tui.ts` → worker.ts。循环在 `packages/opencode/src/session/prompt.ts:1081`：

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
    A["HTTP 请求<br/>HttpApiApp.webHandler"] --> B["SessionHttpApi.prompt<br/>session.ts:293"]
    B --> C["promptSvc.prompt<br/>session/prompt.ts:1052"]
    C --> D["createUserMessage"]
    D --> E["loop() :1343"]
    E --> F["runLoop :1081<br/>while true"]
    F --> G["handle.process :1242<br/>发起一次 LLM 流式请求"]
    G --> H{"结果"}
    H -->|"工具调用"| I["SessionTools.resolve<br/>session/tools.ts:41"]
    I --> J["tool.execute<br/>tool/registry.ts 分发"]
    J --> K["settleToolCall<br/>processor.ts:123"]
    K --> F
    H -->|"'stop' / 'compact' / 'continue'"| F
```

每步的返回值是 `"stop" | "compact" | "continue"`，决定循环是否续步。整个引擎跑在 Effect 上（Effect-TS 的依赖注入与结构化并发贯穿全仓）。

### 工具系统

工具定义即 Effect Schema（`tool/tool.ts:55-66`）：

```ts
export interface Def<Parameters, M> {
  id: string
  description: string
  parameters: Parameters
  jsonSchema?: JSONSchema7
  execute(args: ..., ctx: Context): Effect.Effect<ExecuteResult<M>>
}
```

内置工具注册在 `tool/registry.ts:220-235`（invalid / shell / read / glob / grep / edit / write / task / fetch / todo / search / skill / patch / question / lsp / plan / execute）。执行分发在 `session/tools.ts:81-130`：先触发 `plugin.trigger("tool.execute.before")` 钩子再执行，结果走 `completeToolCall`。bash 实现在 `tool/shell.ts:484`（spawner.spawn）。

### 权限系统与 build/plan 双 agent

`permission/index.ts:28` 的 `evaluate(permission, pattern, ...rulesets)` 对 allow/deny/ask 规则集做通配符匹配；未决时 `Service.check` 触发 Question 问用户。build/plan 双 agent 是内建 agent + 权限 ruleset 的组合（`agent/agent.ts:141-181`）：plan 的 ruleset 把 `edit` 对 `*` deny、只放行 `plans/*.md`，并允许 `plan_exit` 工具；`tool/plan.ts` 的 `plan_exit` 执行时用 Question 问用户是否切到 build agent，然后注入一条 `agent: "build"` 的 user 消息继续跑。切换 agent 本质是「注入一条带 agent 标记的消息」。

### 会话与状态

表定义在 `packages/core/src/session/sql.ts`（`SessionTable` :22 含 revert/permission 列、`MessageTable` :68、`PartTable` :82，JSON 列 + drizzle sqlite）。retry 在 `session/retry.ts:176`（指数退避 policy）；revert 在 `session/revert.ts:38`，依赖 `snapshot/index.ts:67`——每个工作树在 `<data>/snapshot/<project>/<hash>` 下建一个影子 git 仓库，revert = 恢复快照补丁。这是「会话级回滚」的另一种实现（对比 CodePilot 的内存快照栈）。

### client/server 怎么落地

```mermaid
flowchart TB
    subgraph CLIENTS["多个客户端"]
        T["TUI<br/>cli/cmd/tui.ts → RPC → worker"]
        D["桌面 App"]
        W["Web"]
        I["IDE（ACP<br/>acp/service.ts）"]
        S["SDK 客户端<br/>x-opencode-directory 头"]
    end
    T --> SRV["本地 server<br/>Server.listen()"]
    D --> SRV
    W --> SRV
    I --> SRV
    S --> SRV
    SRV --> RT["workspace-routing<br/>按目录路由到实例"]
    RT --> SS["session / prompt.ts"]
    SS --> LLM["模型（75+ 提供商）"]
    SS --> TOOLS["tool/registry.ts"]
    SS --> DB["SQLite 会话<br/>packages/core"]
    SRV -. "SSE /event + WebSocket pty" .-> T
```

TUI 通过 RPC（`cli/cmd/tui.ts:22` `createWorkerFetch`）把 fetch/EventSource 桥接到 worker 内的进程内 `Server.listen()`（`cli/tui/worker.ts:42`）；独立部署用 `opencode serve`。多客户端：SDK 的 `createOpencodeClient` 给请求加 `x-opencode-directory` 头，server 按目录经 workspace-routing middleware 路由到对应实例；事件流是 SSE（`GET /event`），pty 走 WebSocket；ACP 在进程内基于 SDK 实现（`acp/service.ts`）。

### 端到端代码路径

1. TUI 输入 → `cli/cmd/tui.ts` → RPC fetch → `cli/tui/worker.ts:42` `Server.Default().app.fetch`
2. server 收到 → `server/server.ts:41` `HttpApiApp.webHandler`
3. 路由 → `routes/instance/httpapi/handlers/session.ts:293` `SessionHttpApi.prompt` → `promptSvc.prompt`
4. 循环 → `session/prompt.ts:1052` `prompt()` → `createUserMessage` → `loop()`（:1343）→ `runLoop`（:1081）
5. LLM+工具 → `handle.process`（:1242）→ `SessionTools.resolve` 包装 execute → `tool/registry.ts` 分发 → `tool/shell.ts` / `read.ts` / `edit.ts`
6. 结果回传 → `session/processor.ts:123` `settleToolCall` → 续跑下一轮；消息经 `sessions.updateMessage` 持久化
7. 输出 → EventV2Bridge → SSE `/event` → SDK `subscribe`（`sdk.gen.ts:1149` `get.sse`）→ `cli/cmd/run.ts:697` 消费循环打印

### 关键文件表

| 路径 | 职责 |
|---|---|
| `packages/opencode/src/session/prompt.ts` | agent 主循环（runLoop / loop / prompt） |
| `packages/opencode/src/session/processor.ts` | 流式工具调用编排（toolcalls 状态机） |
| `packages/opencode/src/tool/registry.ts` | 工具注册表（内置 + 插件 + MCP） |
| `packages/opencode/src/tool/tool.ts` | Tool.Def 定义与参数解码包装 |
| `packages/opencode/src/permission/index.ts` | allow / deny / ask 规则求值 |
| `packages/opencode/src/agent/agent.ts` | build / plan 等内建 agent 与权限 |
| `packages/core/src/session/sql.ts` | session / message / part 表 |
| `packages/opencode/src/server/server.ts` | effect HTTP server 入口 |
| `packages/opencode/src/acp/service.ts` | ACP（AgentClientProtocol）服务 |

## 5.4 它不适合什么

- **需要「一套架构吃十年」的企业**：Go→TS 迁移已完成，但旧引擎包（packages/core、packages/server）仍与新引擎并存，处于「双引擎过渡期」，迁移遗留的兼容层仍会存在一段时间。
- **重度依赖 GUI 的用户**：桌面 App 仍是 beta，主力界面是终端 TUI。
- **追求「开箱即出活」的用户**：模型需要自己配（它不自带任何模型订阅），本地模型则要求你有 Ollama / vLLM 等环境。
- **与 codex 相比**：没有 codex 那样严格的沙箱与全自动断网模式。它的权限模型是 allow/deny 审批式，而非环境隔离式。

## 5.5 快速上手

```bash
# 官方安装脚本（或 Homebrew / npm）
curl -fsSL https://opencode.ai/install | bash
opencode                          # 启动 TUI
opencode run "任务"               # headless 单发
opencode --continue               # 恢复会话
# 模型配置：~/.config/opencode/ 或项目内 opencode.json
```

## 5.6 本章小结

opencode 给行业的关键词是解耦：把模型、工具、状态与界面分开，一个 server 喂四个客户端；把模型供应商从架构里抽掉，让本地模型和云端模型同权。源码里最有信息量的细节是「plan 模式」的实现：它不是一个独立引擎，而是权限 ruleset（`edit: * deny` + `plan_exit` 工具）加一条「切回 build」的消息注入。权限即配置，agent 即消息——这套极简模型让它 190k stars 之后还能保持「加新能力 = 注册新工具」。另外，MiMo-Code（第七章）fork 自它，opencode 是开源 harness 里被「再创作」最多的一块土壤。

<div class="chap-meta">
<b>下一章</b>第六章 · kimi-code —— 单二进制国产 CLI：视频输入与 AI 原生 MCP 配置
</div>
