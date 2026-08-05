# 第八章 · pi（badlogic）

> 「我讨厌所有编码 agent，所以自己写了一个。」极简主义终端编码 agent + 可复用的 agent 工具包。四个内置工具（read / write / edit / bash），系统提示词不足 1000 token，没有子代理、没有权限弹窗、没有计划模式，把 agent 的每一寸黑盒都掀开给你看。

<div class="chap-meta">
<b>仓库</b> github.com/earendil-works/pi（原 badlogic/pi-mono） · <b>作者</b> Mario Zechner（badlogic，libGDX 作者） · <b>语言</b> TypeScript（monorepo） · <b>许可证</b> MIT · <b>stars</b> ≈ 84k（2026-08） · <b>源码分析基线</b> commit 588915e
</div>

## 8.1 项目概况

pi 的作者是 Mario Zechner，libGDX（Java 游戏框架）的创建者。他带着「市面上的 agent 都是不可解释的黑盒」的怨气写了自己的 agent，在 GitHub 上意外拿到了 84k stars。原来「极简 + 透明」本身就是一种产品。pi 不是单一 CLI，而是一个 agent 工具包 monorepo：「编码 agent」只是它的第一个成品，整套包都可以复用来构建你自己的 agent。

## 8.2 核心功能

- **仅四个内置工具**：`read`、`write`、`edit`、`bash`。与主流 harness 动辄十几二十个工具形成鲜明对比。作者认为工具越多，「模型为何选了它」越不可解释。
- **<1000 token 的系统提示词**：整个 agent 的「人设与规则」压进不足一千 token。提示词短到可以完整读完，agent 的行为边界完全可审。
- **刻意排除的三样东西**：子代理（subagent）、权限弹窗、计划模式。作者认为这三者是「规避责任」的设计，让 agent 看起来更强、实际更难追责。
- **自研差分渲染 TUI（pi-tui）**：只为 pi 的渲染需求定制，避免通用 TUI 框架的闪烁与冗余重绘。
- **会话树**：会话可以 fork（分叉）、compact（压缩），JSONL 存储。会话是有分支的历史，不是单向线。
- **四种运行模式**：交互（TUI）、print（一次性输出）、JSON（结构化输出）、RPC / SDK（程序化调用）。同一个 agent 内核，四套面向。
- **extensions / skills / packages**：扩展机制存在但不喧宾夺主。
- **会话可发布到 Hugging Face**：把真实 agent 会话当成公开数据集，供开源 agent 研究。这在同行中独一份。

## 8.3 源码解剖

### 目录结构（npm workspaces，依赖方向清晰）

```
packages/ai               pi-ai：统一 LLM API、40+ provider、订阅 OAuth（无内部依赖）
packages/agent            pi-agent-core：通用 agent 循环与状态（只依赖 pi-ai）
packages/coding-agent     pi-coding-agent：CLI、四内置工具、会话树、四种模式
packages/tui              pi-tui：TUI 库
packages/client + protocol  CBOR 远程会话协议
packages/server、storage/sqlite-node、evals
```

依赖链是单向的：`pi-ai ← pi-agent-core ← pi-coding-agent`，`pi-tui` 是旁支。想复用组件的话，从哪一层开始用都行。

### 入口与 Agent 循环

bin `pi` → `dist/cli.js` → `src/cli.ts:20 main()` → `src/main.ts`。`main.ts:109 resolveAppMode` 分流四种模式：

```ts
if (parsed.mode === "rpc") return "rpc";
if (parsed.mode === "json") return "json";
if (parsed.print || !stdinIsTTY || !stdoutIsTTY) return "print";
return "interactive";
```

```mermaid
flowchart TD
    A["main.ts:109 resolveAppMode"] --> B{"--mode rpc?"}
    B -->|"是"| RPC["rpc 模式<br/>rpc-mode.ts runRpcMode<br/>CBOR 远程会话"]
    B -->|"否"| C{"--mode json?"}
    C -->|"是"| JSON["json 模式<br/>modes/json-event.ts toJsonEvent"]
    C -->|"否"| D{"--print 或非 TTY?"}
    D -->|"是"| PRINT["print 模式<br/>print-mode.ts runPrintMode"]
    D -->|"否"| TUI["interactive 模式<br/>interactive-mode.ts run()"]
    RPC --> K["同一内核：Agent.prompt → runAgentLoop"]
    JSON --> K
    PRINT --> K
    TUI --> K
```

交互模式：`modes/interactive/interactive-mode.ts:987 run()` 主循环 → :1072 `await this.session.prompt(userInput)`。调用链：`AgentSession.prompt`（`core/agent-session.ts:305`）→ `_runAgentPrompt`（:1064，agent.prompt + retry/compact 续跑）→ `packages/agent/src/agent.ts:346 Agent.prompt` → `runPromptMessages`（:405）→ `agent-loop.ts:95 runAgentLoop` → :155 `runLoop`（外层 while 处理 follow-up / steer 消息，内层 while 处理工具调用）。模型调用在 :299 `streamAssistantResponse` → `streamSimple`（`pi-ai/compat.ts:275`，经 apiProviderRegistry 分发到具体 provider）。工具执行 :411 `executeToolCalls` → :666 `executePreparedToolCall` **直接 `tool.execute`**，没有审批层。

### 工具系统：四个工具在 coding-agent 层，不在 agent-core 层

一个重要的架构事实：四个内置工具实现在 **pi-coding-agent**（`core/tools/read.ts` createReadTool :349、`bash.ts` createBashTool :497、`edit.ts`、`write.ts`），而 pi-agent-core 只定义契约与调度、不实现任何工具。定义方式：TypeBox schema + `ToolDefinition`（`extensions/types.ts`）→ `tool-definition-wrapper.ts wrapToolDefinition` 转成 pi-agent-core 的 `AgentTool`：

```ts
// packages/agent/src/types.ts:380
export interface AgentTool<...> extends Tool<TParameters> {
  label: string;
  prepareArguments?: (args: unknown) => Static<TParameters>;
  execute: (toolCallId, params, signal?, onUpdate?) => Promise<AgentToolResult<TDetails>>;
  executionMode?: ToolExecutionMode; // "sequential" | "parallel"
}
```

组装：`core/tools/index.ts:168 createCodingTools` 返回 `[read, bash, edit, write]`。**四工具不是「没做」，是「只做了四个」**——想加第五个？`createCodingTools` 数组里加一项就行，但作者不打算加。

### 权限与安全：代码层面的实相

`executePreparedToolCall`（`agent-loop.ts:666`）对默认工具无条件执行：

```ts
const result = await prepared.tool.execute(
  prepared.toolCall.id, prepared.args as never, signal, (partialResult) => { ... });
```

唯一的预执行钩子是 `config.beforeToolCall`（`agent-loop.ts:600 prepareToolCall` 内调用，可 `block`），但 coding-agent 只用它做 `tool_call` 事件透传，不拦默认工具（`core/agent-session.ts:480`：`if (!runner.hasHandlers("tool_call")) return undefined`）。bash 没有危险命令门控，只有可注入的 `BashSpawnHook`（spawn 前改写上下文，供沙箱扩展用）——安全隔离是留给外部扩展的。

### 会话与状态：JSONL 会话树

`core/session-manager.ts`：文件在 `<agentDir>/sessions/--<cwd 编码>--/<ts>_<id>.jsonl`（`getDefaultSessionDirPath` :476，`agentDir` 默认 `~/.pi/agent`）。每行一个 entry（`SessionHeader` + `message / compaction / branch_summary / custom / label` 等类型），`parentId` 链成树，`leafId` 指向当前叶（`SessionManager` :855，`_appendEntry` :1044 追加并落盘）。**fork**：`createBranchedSession`（:1412）沿 `getBranch(leafId)` 保留路径、去 label 重链，写新 `<ts>_<id>.jsonl` 并记录 `parentSession` 头。**compact**：`CompactionEntry`（含 `firstKeptEntryId`）+ `buildSessionContext`（:418）沿叶路径重放、省略旧条目；摘要生成在 `core/compaction/compaction.ts`。持久化触发：`agent-session.ts:656` 在 `message_end` 事件里 `appendMessage(event.message)`——**一次会话就是一行行 JSONL，可 diff、可 grep、可发布**。

```mermaid
flowchart TB
    S0["会话头<br/>sessions/--cwd--/&lt;ts&gt;_&lt;id&gt;.jsonl"] --> S1["entry 1（message）"]
    S1 --> S2["entry 2（message）"]
    S2 --> S3["entry 3（tool_call…）"]
    S3 -->|"fork：createBranchedSession :1412"| B1["分支：entry 4'（message）<br/>新文件，parentSession 头"]
    S3 -->|"继续主线"| S4["entry 4（message）"]
    B1 --> B2["分支继续…"]
    S4 -->|"compact：CompactionEntry<br/>+ buildSessionContext :418"| CP["摘要 entry<br/>旧条目省略重放"]
    CP --> S5["继续新消息"]
    S5 --> LEAF["leafId 指向当前叶"]
```

### 独特机制：system prompt 与订阅登录

**system prompt**（`core/system-prompt.ts buildSystemPrompt`）：无 context files / skills 时正文约 300 token——「You are an expert coding assistant operating inside pi…」+ `Available tools:` 每工具一行 + `Guidelines:` 几条 + 文档路径指引 + 当前工作目录。短到能整篇读。

**订阅登录**（全在 pi-ai `src/auth/oauth/`，`load.ts` 用动态 import 按需加载避免 bundler 追踪）：

| 订阅 | 实现 | 机制 |
|---|---|---|
| Claude Pro / Max | `anthropic.ts` | OAuth PKCE，`claude.ai/oauth/authorize`，本地 `localhost:53692/callback`，scope 含 `org:create_api_key user:inference user:sessions:claude_code user:mcp_servers`，用 create_api_key 换 API key |
| ChatGPT Plus | `openai-codex.ts` | `auth.openai.com` PKCE + `localhost:1455/auth/callback`，另有 device code 流 |
| Copilot | `github-copilot.ts` | device code 流（`/login/device/code` → `copilot_internal/v2/token`），伪装 VS Code 头 `GitHubCopilotChat/0.35.0` |

凭据存 `~/.pi/agent/auth.json`（0600 权限）。「订阅价即成本」在代码里就是这三套 OAuth 实现。

### 端到端代码路径

1. 输入：`interactive-mode.ts:1072 session.prompt(userInput)`（print 模式 `print-mode.ts runPrintMode`；rpc 模式 `rpc-mode.ts runRpcMode`）
2. 入队：`agent-session.ts:305 AgentSession.prompt` → :1064 `_runAgentPrompt` → `agent.ts:346 Agent.prompt` → :405 `runPromptMessages`
3. 循环：`agent-loop.ts:95 runAgentLoop` → :155 `runLoop`（外循环 steer / follow-up + 内循环工具批处理）
4. 模型调用：`agent-loop.ts:299 streamAssistantResponse` → `streamSimple`（`pi-ai/compat.ts:275`）→ provider 流 → :333-359 事件回放
5. 工具执行：`agent-loop.ts:411 executeToolCalls` → :600 `prepareToolCall`（校验 + beforeToolCall）→ :666 `executePreparedToolCall` → `tool.execute`（bash / read / write / edit）
6. 回传：toolResult 消息推入 `currentContext.messages` + `newMessages`（agent-loop.ts:218-221）→ `turn_end` / `agent_end` 事件
7. 输出 / 持久化：`agent-session.ts:640 _handleAgentEvent` 转发 UI 并 :656 `appendMessage` 落盘；TUI 渲染（pi-tui），print 模式写 stdout

### 关键文件表

| 路径 | 职责 |
|---|---|
| `packages/coding-agent/src/cli.ts` | `pi` 二进制入口 |
| `packages/coding-agent/src/main.ts` | 模式解析与四种模式分流 |
| `packages/coding-agent/src/modes/interactive/interactive-mode.ts` | TUI 交互主循环 |
| `packages/coding-agent/src/core/agent-session.ts` | 会话生命周期 / 事件持久化 / retry / compact 协调 |
| `packages/agent/src/agent-loop.ts` | 通用 agent 循环（steer / 工具批处理 / 流式） |
| `packages/agent/src/agent.ts` | Agent 状态机（prompt / steer / followUp） |
| `packages/ai/src/compat.ts` | streamSimple / stream 统一模型调用 |
| `packages/coding-agent/src/core/tools/` | read / write / edit / bash 四内置工具 |
| `packages/coding-agent/src/core/session-manager.ts` | JSONL 会话树 / fork / compact |
| `packages/coding-agent/src/core/system-prompt.ts` | 默认系统提示词 |
| `packages/ai/src/auth/oauth/` | Claude Pro / ChatGPT / Copilot 订阅 OAuth |

## 8.4 它不适合什么

- **企业 / 生产环境**：没有内置审批与沙箱，默认裸奔。需要自行套容器或策略沙箱，安全责任在用户肩上。这不是疏漏，是设计选择。
- **需要「agent 自己搞不定时找人」的用户**：没有权限弹窗意味着没有「人机交接点」，大模型直接执行所有命令，胆小慎用。
- **长程复杂任务**：极简内核没有记忆分层、没有 checkpoint 子代理、没有 judge 验收。100 步以上的大重构不是它的主场（那是 MiMo-Code 的地盘）。
- **希望开箱即得完整 agent 的用户**：monorepo 的工具包取向意味着有些能力（如 Slack bot、pods）需要你自己组装。

## 8.5 快速上手

```bash
# 安装方式见仓库 README（npm 包发布）
pi                                             # 交互式 TUI
pi "直接改掉所有的 console.log"                 # 单发模式
pi --json "…"                                  # JSON 输出
# 用你的订阅账号：登录 Claude Pro / ChatGPT Plus / Copilot 即可
```

## 8.6 本章小结

pi 是本书的反例：它证明当一个赛道疯狂做加法时，减法也是蓝海。四个工具、千 token 提示词、零弹窗，换来的是完全可解释，agent 的每一步决策空间小到可以复盘。源码里最诚实的细节是 `executePreparedToolCall` 里那行无条件执行的 `tool.execute`——没有审批层不是忘了写，是故意的。而「订阅价即成本」在 pi-ai 里是三套认真的 OAuth 实现（连伪装 VS Code 头去薅 Copilot 的招都有）。它和 kimi-code 共享同一套 TUI 库这件事，说明 2026 年的 agent 开发正在组件化：LLM 接入层、运行时层、界面层是可以独立使用的积木。

<div class="chap-meta">
<b>下一章</b>第三篇 · 桌面与工作台派 —— 从第九章 CodePilot 开始
</div>
