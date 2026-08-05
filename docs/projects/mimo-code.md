# 第七章 · MiMo-Code（Xiaomi MiMo）

> 小米开源的终端原生编码 agent harness，口号「Where Models and Agents Co-Evolve」。它本质是 opencode 的深度 fork，但改造的深度足以让它自成一家：四层持久记忆、独立 checkpoint 子代理、KV-cache 继承，专治长程任务（200+ 步）的「失忆」与「崩溃」。

<div class="chap-meta">
<b>仓库</b> github.com/XiaomiMiMo/MiMo-Code · <b>作者</b> 小米 MiMo 团队 · <b>语言</b> TypeScript · <b>许可证</b> MIT · <b>stars</b> ≈ 12.6k（2026-08） · <b>血缘</b> opencode 的 fork · <b>源码分析基线</b> commit bf2d300
</div>

## 7.1 项目概况

MiMo-Code 以 opencode 为底座（包名改为 `@mimo-ai/*`），把重心押在了所有 agent 的通病上：长程任务的稳定性。普通 agent 跑到 100 步、200 步之后，会忘记最初的意图、把上下文撑爆、中途崩溃丢进度。MiMo-Code 用一套记忆加 checkpoint 体系正面回应了这个问题，VentureBeat 等媒体曾报道它在超长任务（200+ 步）上表现出色。它也是「模型厂商做 harness」的典型：小米的 MiMo 系列模型与这套 harness 一起迭代，模型和 agent 互相倒逼。

## 7.2 核心功能

- **四层持久记忆**：

| 层 | 文件 | 职责 |
|---|---|---|
| 长期意图 | `MEMORY.md` | 用户目标、项目约定。跨会话不变的「初心」 |
| 断点 | `checkpoint.md` | 任务进展到哪、下一步做什么 |
| 中间笔记 | `notes.md` | 调研中发现的可复用事实 |
| 进度日志 | `tasks/` | 按任务记录的工作日志（SQLite FTS5 全文检索） |

- **独立 checkpoint-writer 子代理**：它继承父代理的 KV cache，把「写 checkpoint」的成本压到几乎为零（不需要重读上下文），因而可以高频、廉价地落盘。
- **自动触发机制**：上下文用到 20% / 45% / 70% 时自动触发 checkpoint；崩溃后可基于 checkpoint 重建任务状态。「任务做到一半崩了」不再意味着丢全部进度。
- **build / plan / compose 三种模式**：Tab 切换；首条消息后锁定模式，防止任务中途「模式漂移」。
- **on-demand 并行子代理**：按需派生子代理并行干活。
- **`/goal` + 独立 judge 模型**：设定完成条件后，由独立 judge 模型验证「真的做完了吗」，防止 agent 过早乐观收尾。这是 long-horizon 任务的头号失败模式。
- **JS 工作流脚本**：`deep-research` 等多步工作流写成 JS 脚本复用；20+ 内置 skills。
- **自我进化**：`/dream`、`/distill` 让 agent 总结自己的经验、沉淀成可复用的 skill/记忆；`/voice` 语音输入。

## 7.3 源码解剖

### 目录结构（对比 opencode：大合并）

相对 opencode 的 monorepo（30 包），MiMo-Code 拍平成了 19 包：`core / server / protocol / llm / cli / client / codemode / effect-*` 全部删除，收进单包 `packages/opencode`（包名 `@mimo-ai/cli`，`"exports": {"./*": "./src/*.ts"}`）。新增了 opencode 完全没有的源码目录：`memory/`、`actor/`、`task/`、`workflow/`、`cron/`、`team/`、`inbox/`、`history/`、`metrics/`、`file/`。

### 入口与 Agent 循环

入口 `packages/opencode/bin/mimo`。循环与 opencode 同源（`session/prompt.ts:2482 prompt()` → `loop()` :4231 → `runLoop` :3131），关键差异是**按 agentID 隔离消息切片**：

```ts
// prompt.ts:3131-3135
while (true) {
  if (!agentID || agentID === "main") yield* status.set(sessionID, { type: "busy" })
  yield* inbox.drain(sessionID, agentID ?? "main").pipe(Effect.ignore)

  // F37: filter by agentID so subagent slices stay isolated ...
  let msgs = yield* MessageV2.filterCompactedEffect(sessionID, {
    contextFrom: session.contextFrom, contextWatermark: session.contextWatermark,
    agentID: agentID ?? "main",
  })
```

主 agent 与多个 actor 在**同一个 sessionID 下并发跑**（各看各的消息切片）。对比 opencode 的父子 session 独立切片，这是「子代理即同一会话的分片」的设计。

### 工具系统与写沙箱

工具定义机制与 opencode 相同（Effect Schema），但内置工具更多：`tool/registry.ts:240-267`（bash / read / edit / write / actor / memory / history / task / cron / session / workflow / toolscript …）。新增 actor 工具（`tool/actor.ts`，spawn / run / wait / cancel 子代理）、session 工具（peer 互发消息）、workflow 工具（`tool/workflow.ts` 内联 JS 编排）。

安全上有一个 opencode 没有的闸门：所有写工具收敛到 `tool/external-directory.ts:89 assertWriteAllowed`，它调用 `tool/memory-path-guard.ts` 的 `assertAgentWriteSandbox`——**checkpoint-writer 只能写 memory 树**，别的地方碰不得。

### checkpoint-writer 子代理与 KV-cache 继承（全书的重点机制）

agent 定义在 `agent/agent.ts:343-385`，没有 prompt 字段，因为 fork 契约冻结了父上下文。触发点在 `session/checkpoint.ts:586 tryStartCheckpointWriter`：fork 时用 `buildPrefix`（`session/llm-request-prefix.ts:47`）把**父 agent 的 system + tools + 到 watermark 为止的全部消息**冻结进 `ForkContext`（`actor/spawn.ts:70-112`）；子代理的 runLoop 走 fork 分支（`prompt.ts:3613-3654`）：

```ts
// prompt.ts:3653-3655
const modelMsgs: ModelMessage[] = [...forkCtx.inheritedMessages, ...ownNewModelMsgs]
// additions is empty for fork agents: system is taken verbatim from forkCtx.system.
```

整条链路画成图——注意「继承 KV cache」的关键在中间那一步：

```mermaid
flowchart TD
    A["主代理 runLoop<br/>上下文用到 20% / 45% / 70%"] --> B["tryStartCheckpointWriter<br/>session/checkpoint.ts:586"]
    B --> C["buildPrefix<br/>llm-request-prefix.ts:47<br/>冻结父 system + tools + 消息到 watermark"]
    C --> D["ForkContext<br/>actor/spawn.ts:70-112"]
    D --> E["checkpoint-writer 子代理启动<br/>agent/agent.ts:343-385<br/>（无 prompt 字段，契约冻结）"]
    E --> F["子代理首请求 = 父请求前缀逐字节相同<br/>prompt.ts:3653-3655"]
    F --> G["命中 provider KV / prompt cache<br/>写 checkpoint 成本 ≈ 0"]
    G --> H["Write 工具落盘<br/>memory-path-guard 限写 memory 树"]
    H --> I["checkpoint.md / MEMORY.md / notes.md / tasks/"]
```

子代理的首次 LLM 请求与父代理的请求前缀字节一致，直接命中 provider 的 KV/prompt cache（源码注释原文："Schema parity with parent … prompt-cache parity"）——这就是「继承 KV cache」的实相：不是共享什么缓存句柄，而是**让请求前缀逐字节相同**，占缓存的便宜。工具可见性也用 `forkCtx.parentPermission` 对齐（prompt.ts:3700）。写入由 writer 用 Write 工具完成，受 memory-path-guard 限制只能写 memory 树（`checkpoint.ts:120-137` 先播种模板）。

### /goal 与 judge 模型

`session/goal.ts`：`JUDGE_SYSTEM`（:64）、`evaluate`（:144，独立模型调用、temperature 0、结构化输出 Verdict）。runLoop 停止前过 `goalGate`（`prompt.ts:2763-2830`）：

```mermaid
flowchart TD
    A["runLoop 准备停止"] --> B{"已设定 /goal 目标?"}
    B -->|"否"| C["直接结束"]
    B -->|"是"| D["goalGate<br/>prompt.ts:2763-2830"]
    D --> E["judge 模型读完整 transcript<br/>session/goal.ts evaluate :144"]
    E --> F{"条件满足?"}
    F -->|"满足"| C
    F -->|"不满足"| G{"已重试 12 次?<br/>MAX_GOAL_REACT"}
    G -->|"否"| H["重新注入目标信息，继续跑"]
    H --> D
    G -->|"是"| C
    C --> I["fail-open：judge 出错也允许停止"]
```

judge 读完整 transcript 判定条件是否满足，不满足则重新注入继续跑，上限 `MAX_GOAL_REACT=12`（prompt.ts:165）；judge 失败时 fail-open 允许停止（不阻塞用户）。

### 四层记忆的落盘

`session/checkpoint-paths.ts` 定义路径：`checkpoint.md`（`<data>/memory/sessions/<sid>/`）、`MEMORY.md`（`<data>/memory/projects/<pid>/`）、`notes.md`、`tasks/<tid>/progress.md`；模板在 `session/checkpoint-templates.ts`（checkpoint 分 §1-§11 节，每节有 token 预算）。resume 路径是 `session/prompt.ts:367 rebuildFromCheckpoint`：把 checkpoint.md 读回上下文续跑。

### 权限：plan 模式的 hardPermission

build / plan / compose 三 agent 在 `agent/agent.ts:131-221`。相对 opencode 的改动：plan agent 新增 `hardPermission` 字段（agent.ts:193-205，`edit: {"*": "deny", plans/*.md: "allow"}`），注释明言「用户 / session 配置不得放松它，运行时重新追加，永远最后生效」——opencode 只用了可被用户规则覆盖的 `Permission.merge`。

### 端到端代码路径

1. 输入 → `bin/mimo` → `cli/cmd/tui.ts`（或 `run.ts`）
2. server 收到 → `server/server.ts:94 listen` → Hono 路由 `routes/instance/session.ts:1089` `SessionPrompt.Service.use(svc.prompt)`
3. 循环 → `session/prompt.ts:2482 prompt()` → `loop`（:4231）→ `runLoop`（:3131）
4. LLM+工具 → `resolveTools`（:1080，含 actor 工具白名单）→ `handle.process`；fork 分支（:3613）重放 `inheritedMessages`
5. 工具执行 → `tool/registry.ts` 分发；写工具经 `assertWriteAllowed`（`tool/external-directory.ts:89`）→ `memory-path-guard.ts`
6. 结果回传 → `session/processor.ts` settle → bus → SSE（`routes/global.ts`）→ 客户端
7. 输出 → TUI 渲染（含 goal 判定标记，`cli/cmd/tui/feature-plugins/sidebar/goal.tsx`）

### 关键文件表

| 路径 | 职责 |
|---|---|
| `packages/opencode/src/session/prompt.ts` | 主循环 + fork 分支 + goalGate（4828 行） |
| `packages/opencode/src/session/checkpoint.ts` | checkpoint-writer 触发 / 进度 / settle |
| `packages/opencode/src/session/checkpoint-paths.ts` | 四层记忆文件路径 |
| `packages/opencode/src/session/checkpoint-templates.ts` | checkpoint / memory / notes 模板与分节预算 |
| `packages/opencode/src/session/goal.ts` | /goal judge 模型实现 |
| `packages/opencode/src/actor/spawn.ts` | ForkContext 冻结与 actor 生命周期 |
| `packages/opencode/src/session/llm-request-prefix.ts` | 父请求前缀捕获（KV cache 对齐） |
| `packages/opencode/src/tool/memory-path-guard.ts` | checkpoint-writer 写沙箱 |
| `packages/opencode/src/agent/agent.ts` | build / plan / compose / checkpoint-writer 定义与 hardPermission |
| `packages/opencode/src/tool/task.ts` + `task/task.sql.ts` | 任务树 SQLite + progress 日志 |

## 7.4 它不适合什么

- **短平快任务用户**：记忆与 checkpoint 体系在 5 分钟任务上是杀鸡用牛刀，多了几层文件与机制。
- **对「fork 血缘」敏感的用户**：它继承 opencode 的架构，也继承 opencode 的迁移遗留（旧引擎包仍并存）；上游的变动需要自行跟随。
- **偏好极简透明的用户**：四层记忆 + 子代理 + judge 模型，内部状态比 pi（第八章）复杂一个数量级，出问题时的排查面更大。
- **不使用 MiMo 模型也不自配 key 的用户**：虽然兼容 75+ 提供商，但「模型与 agent 共进化」的独特价值主要在 MiMo 模型上兑现。

## 7.5 快速上手

```bash
# 安装：README 提供脚本（继承 opencode 的单二进制分发方式）
mimo                                          # 交互式 TUI
mimo /goal 目标描述                           # 设定目标 + 独立验收
mimo /distill                                 # 沉淀经验为 skill
mimo /voice                                   # 语音输入
```

## 7.6 本章小结

MiMo-Code 是全书中把「记忆系统」设计得最认真的一家。两个机制值得所有长程 agent 借鉴：把 checkpoint 做成独立子代理并共享 KV cache（实相是 fork 时冻结父请求前缀、让子代理首请求与父请求逐字节相同以命中 prompt cache）；以及四层记忆分工，长期意图、断点、笔记、日志各司其职，而不是一个 `CONTEXT.md` 大杂烩。plan 模式的 hardPermission（用户配置也改不动它）则是安全上比 opencode 更进一步的地方。fork 起家不丢人，解决别人没解决的真问题才是本事。

<div class="chap-meta">
<b>下一章</b>第八章 · pi —— 四个内置工具的极简主义：<1000 token 的系统提示词
</div>
