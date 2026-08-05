# 第六章 · kimi-code（Moonshot AI）

> 月之暗面（Moonshot AI）的终端编码代理：读改代码、执行 shell 命令、搜索文件、抓网页，自主规划下一步行动。国产 CLI 里把「开箱体验」做到极致的一个：单二进制、免 Node.js、视频输入、AI 原生 MCP 配置。

<div class="chap-meta">
<b>仓库</b> github.com/MoonshotAI/kimi-code · <b>作者</b> Moonshot AI（月之暗面） · <b>语言</b> TypeScript · <b>许可证</b> MIT · <b>stars</b> ≈ 6.0k（2026-08） · <b>前身</b> kimi-cli（Python 版，≈ 10.8k stars） · <b>源码分析基线</b> commit e357028
</div>

## 6.1 项目概况

kimi-code 是 kimi-cli（Python 版）的下一代 CLI，安装时自动迁移旧版配置与会话。它没有跟随「桌面化」潮流，坚持把体验打磨在终端里。但「终端」并不妨碍它塞进一些相当激进的功能：把一段屏幕录屏拖进终端，让 agent 照着录像写出代码，这是目前其他头部 harness 都没有的输入形态。6.0k stars 在国产同类里不算多，但它与 Kimi 模型家族（以及 K2 系列的长上下文）的绑定，让它在 Kimi 生态用户中口碑稳定。

## 6.2 核心功能

- **单二进制一键安装**：免 Node.js、免编译，下载即用。对非开发者环境最友好的一档。
- **专为长会话优化的 TUI + 快速启动**：冷启动快、会话恢复快，长对话不卡顿。
- **视频输入**：拖入录屏文件（比如把 bug 复现过程录下来），agent 观看后直接产出代码。把「说不清的问题」变成「看得见的任务」。
- **AI 原生 MCP 配置**：`/mcp-config` 用自然语言对话式地增改 MCP 工具、完成 OAuth 认证。配工具像聊天一样，不用读文档。
- **插件市场 + 子代理**：内置 coder / explore / plan 三类子代理，分别负责实现、调研与规划。
- **生命周期 hooks**：在关键节点（如执行危险命令前）挂钩子做门控。安全策略走「拦截点」而不是「全盘审批」。
- **ACP 接入**：通过 Agent Client Protocol 嵌入 Zed / JetBrains 等 IDE，终端 agent 也能当 IDE 的引擎。
- **`kimi -p` 单发模式**、262K 上下文、JSON streaming 输出。

## 6.3 源码解剖

### 目录结构（pnpm monorepo）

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

一个有意思的血缘：`packages/pi-tui` 和 pi（第八章）的 TUI 是同一个库——终端 agent 的 TUI 渲染已经组件化了。

### 入口与 Agent 循环

入口链：`apps/kimi-code/src/main.ts:143 main()` → commander → `handleMainCommand`（main.ts:46）分流 `runPrompt`（print 模式）或 `runShell`（TUI 模式）→ `runShell`（`src/cli/run-shell.ts:39`）创建 `createKimiHarness`（node-sdk/src/sdk-rpc-client.ts:138）并 `tui.start()`。用户输入在 `apps/kimi-code/src/tui/kimi-tui.ts:1443`：

```ts
void session.prompt(sdkInput).catch((error: unknown) => {
  const message = formatErrorMessage(error);
  this.failSessionRequest(`Failed to send: ${message}`);
});
```

`session.prompt` 进入 `packages/agent-core/src/agent/turn/index.ts:166 TurnFlow.prompt` → `launch` → `turnWorker`（:400）→ `runOneTurn`（:567）→ 核心循环 `loop/run-turn.ts:89 runTurn`：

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
    D --> E["runTurn（while true）<br/>loop/run-turn.ts:89"]
    E --> F["executeLoopStep<br/>loop/turn-step.ts:79"]
    F --> G["KosongLLM.stream<br/>kosong generate()"]
    G --> H{"工具调用?"}
    H -->|"否"| I["本步结束，进入下一步或收尾"]
    H -->|"是"| J["runToolCallBatch<br/>loop/tool-call.ts:138"]
    J --> K["prepareToolCall :291<br/>PreToolUse hooks + 权限"]
    K --> L["ToolScheduler<br/>loop/tool-scheduler.ts:24"]
    L --> M["execution.execute(ctx)"]
    M --> N["tool.result 事件 → 结果入 context"]
    N --> E
    I --> E
```

模型调用封装为 `LLM` 接口（`loop/llm.ts`），由 `KosongLLM`（`agent/turn/kosong-llm.ts:69`）实现（走 kosong 包的 `generate()`，含完成预算、媒体降级重发）。工具编排：`loop/tool-call.ts:138 runToolCallBatch` → `prepareToolCall` → `ToolScheduler`（`loop/tool-scheduler.ts:24`，按资源访问冲突并行/排队，结果按 provider 顺序回传）。

### 工具系统

核心契约在 `loop/types.ts:157`：

```ts
export interface ExecutableTool<Input = unknown> extends Tool {
  resolveExecution(input: Input): ToolExecution | Promise<ToolExecution>;
}
// RunnableToolExecution: accesses / display / approvalRule / matchesRule / execute
```

内置工具在 `tools/builtin/`：`shell/bash.ts` BashTool、`file/read/write/edit/glob/grep/read-media.ts`、`web/web-search|fetch-url.ts`、`state/todo-list.ts`、`collaboration/`（AskUserQuestion、agent-swarm）等。组装与分发在 `agent/tool/index.ts`：`builtinTools: Map<string, BuiltinTool>`（:49）、`mcpTools: Map<string, McpToolEntry>`（:52）、`loopTools` getter（:956）按 progressive disclosure 合并内置 + MCP；MCP 工具命名 `mcp__<server>__<tool>`（`mcp/tool-naming.ts`）。

### 权限与 hooks

`PermissionManager.beforeToolCall`（`agent/permission/index.ts:96`）遍历策略集，其中 `PreToolCallHookPermissionPolicy`（`policies/pre-tool-call-hook.ts:10`）触发 `PreToolUse` 生命周期 hook：

```ts
const hookResult = await this.agent.hooks?.triggerBlock('PreToolUse', {
  matcherValue: context.toolCall.name,
  signal: context.signal,
  inputData: { toolName: context.toolCall.name, toolInput: ..., toolCallId: ... },
});
```

触发点：`loop/tool-call.ts:291 prepareToolCall` 里先跑 `runPrepareToolExecutionHook`（:412，可改参/阻断），再 `runAuthorizeToolExecutionHook`（:469）。其他策略：`fallback-ask.ts`、`yolo-mode-approve.ts`、`plan-mode-*`、`user-configured-rules.ts`；模式由 `PermissionManager.mode` 控制（manual / auto / yolo）。「hooks 门控危险调用」在代码里就是这个：权限判断本身是一个策略插槽，hooks 是其中的一个实现。

### 会话与状态

`config/path.ts:5` 的 `resolveKimiHome()` → `KIMI_CODE_HOME` 或 `~/.kimi-code`；配置为 `config.toml`。迁移：`config/migrations.ts` 用 marker 文件 `<home>/migrations-effort.json` 记录已执行过的迁移；`packages/migration-legacy/` 负责把旧 `~/.kimi/`（kimi-cli）迁入 `~/.kimi-code/`。会话存储：`session/store/session-store.ts:75` 的 `sessionsDir = join(homeDir, 'sessions')`，每个会话在 `sessions/<workdir-key>/<id>/` 下，`state.json` 记状态，每 agent 子目录一份 `wire.jsonl`（:588/688）。

### 独特机制：视频输入、/mcp-config、SEA 打包

- **视频输入没有 ffmpeg 抽帧**。`tools/support/video-delivery.ts:78 deliverVideoContent`：优先走 provider 的视频上传通道（`ms://<id>` 引用），失败回退 base64 `data:` 内联：

```mermaid
flowchart LR
    A["用户拖入录屏"] --> B["ReadMediaFile<br/>tools/builtin/file/read-media.ts:301"]
    B --> C["deliverVideoContent<br/>video-delivery.ts:78"]
    C --> D{"provider 支持视频上传?"}
    D -->|"是"| E["上传通道<br/>ms://&lt;id&gt; 引用"]
    D -->|"否"| F["base64 data: 内联<br/>video_url 回退"]
    E --> G["模型直接消费视频<br/>resolvePromptMedia"]
    F --> G
```

```ts
return {
  type: 'video_url',
  videoUrl: { url: `data:${input.mimeType};base64,${base64}` },
};
```

`ReadMediaFile`（`tools/builtin/file/read-media.ts:301`）与 turn 级媒体解析（`runOneTurn` 的 `resolvePromptMedia`）共用这条通道。模型得能直接消费视频——这也是它绑定 Kimi 模型家族的原因。

- **`/mcp-config` 不是命令代码，是一个对话式 skill**：`packages/agent-core/src/skill/builtin/mcp-config.md`（元数据 `disableModelInvocation: true`），由模型按 skill 里的流程执行登录/编辑 `mcp.json` 三步。这解释了它为什么「像聊天一样」。

- **单二进制是 Node SEA**（Single Executable Application），不是 pkg：`apps/kimi-code/scripts/native/{01-bundle,02-sea-blob,03-inject,04-sign,05-verify}.mjs` 五步流水线，`build.mjs` 要求 Node ≥24.15；minidb 的 text-build worker 作为 SEA worker 注入。

### 端到端代码路径

1. 输入：`kimi-tui.ts:1443 session.prompt`（print 模式为 `cli/run-prompt.ts:647`）
2. 入队：`session/index.ts` → `agent/turn/index.ts:166 TurnFlow.prompt` → `launch`
3. 循环：`turn/index.ts:400 turnWorker` → :567 `runOneTurn` → `loop/run-turn.ts:89 runTurn`（while true）
4. 模型调用：`loop/turn-step.ts:79 executeLoopStep` → `KosongLLM.stream` → kosong `generate()`
5. 工具执行：`loop/tool-call.ts:138 runToolCallBatch` → :291 `prepareToolCall`（hook + 权限）→ `ToolScheduler` → `execution.execute(ctx)`
6. 回传：`tool-call.ts` finalize → `dispatchEvent({type:'tool.result'})`（:167-171），结果入 context
7. 输出：`apps/kimi-code/src/tui/controllers/streaming-ui.ts`；print 模式 `run-prompt.ts:468` 的 `PromptJsonWriter/PromptTranscriptWriter`

### 关键文件表

| 路径 | 职责 |
|---|---|
| `apps/kimi-code/src/main.ts` | 进程入口 / commander 分流 |
| `apps/kimi-code/src/cli/run-shell.ts` / `run-prompt.ts` | TUI 模式 / headless 模式宿主 |
| `packages/agent-core/src/loop/run-turn.ts` | turn 级循环（收敛 / 步数上限） |
| `packages/agent-core/src/loop/turn-step.ts` | 单步（provider 调用 + 重试 + 降级） |
| `packages/agent-core/src/loop/tool-call.ts` | 工具调用全流程（hook / 权限 / 调度 / 结果） |
| `packages/agent-core/src/agent/permission/` | PermissionManager + 策略集 |
| `packages/agent-core/src/agent/tool/index.ts` | 内置 + MCP 工具表、loopTools |
| `packages/agent-core/src/tools/builtin/` | 内置工具（Bash / Read / Write / Edit / …） |
| `packages/agent-core/src/mcp/` | MCP 客户端与工具命名 |
| `packages/agent-core/src/config/path.ts` / `migrations.ts` | home / config 路径与迁移 |
| `packages/agent-core/src/session/store/session-store.ts` | 会话目录 / state.json / wire.jsonl |
| `packages/agent-core/src/tools/support/video-delivery.ts` | 视频上传 / 内联递送 |
| `packages/agent-core/src/skill/builtin/mcp-config.md` | /mcp-config 对话式 skill |
| `apps/kimi-code/scripts/native/build.mjs` | SEA 打包 |

## 6.4 它不适合什么

- **非 Kimi 生态的深度用户**：虽然兼容 OpenAI 系 API，但订阅登录、长上下文优化都围绕 Kimi 模型展开。如果你压根不用 Kimi，视频输入的优势还在，但整体契合度打折。
- **需要 GUI / Web 界面的用户**：它是纯终端工具。
- **希望「完全自主放权」的用户**：hooks 门控是「拦一下」，不是「沙箱隔离」。无人值守全自动的场景，codex 的沙箱模式更对口。
- **企业安全审计场景**：权限模型是钩子式而非沙箱式，缺少 codex 那样的环境隔离背书。

## 6.5 快速上手

```bash
# 安装脚本见 README（单二进制，免 Node.js）
kimi                                          # 交互式 TUI
kimi -p "帮我看看这个项目怎么跑起来"          # 单发模式
kimi /mcp-config                              # 对话式配置 MCP 工具
# 登录：Kimi 账号 OAuth，或配置 Moonshot Open Platform API key
```

## 6.6 本章小结

kimi-code 的启示：终端的体验天花板还没到顶。别家在比沙箱、比并行的时候，它在比「输入的另一端」，把视频拖进终端、用自然语言配 MCP，都是在降低「把任务说清楚」的成本。源码里最有信息量的三个点：视频输入没有抽帧预处理，靠的是 provider 视频通道（这也解释了它为什么深度绑定 Kimi 模型）；`/mcp-config` 是 skill 不是命令（「AI 原生配置」= 把配置流程写进提示词）；单二进制是 Node SEA 五步流水线打包的。它和 pi 共享同一个 TUI 库这件事，则是「harness 组件化」的又一块拼图。

<div class="chap-meta">
<b>下一章</b>第七章 · MiMo-Code —— opencode 的深度 fork：KV-cache checkpoint 与四层持久记忆
</div>
