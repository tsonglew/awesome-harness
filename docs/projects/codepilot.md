# 第九章 · CodePilot（op7418）

> 多模型 AI agent 桌面客户端，以编码工具起步，扩展为通用 agent 客户端。它的独特之处在形态与引擎的分离：桌面 GUI 管交互，AI SDK 与 Claude Code CLI 两个引擎按需分管任务，还能被 Telegram / 飞书 / QQ / 微信遥控。

<div class="chap-meta">
<b>仓库</b> github.com/op7418/CodePilot · <b>作者</b> op7418 · <b>语言</b> TypeScript（Electron + Next.js） · <b>许可证</b> BSL-1.1（个人免费，2029 转 Apache-2.0） · <b>stars</b> ≈ 6.4k（2026-08） · <b>源码分析基线</b> commit 979fda5
</div>

## 9.1 项目概况

CodePilot 是「桌面派」的代表：它不把终端当主场，而是做一个原生桌面应用，窗口、分屏、图形化会话，把 agent 能力嵌入 GUI 工作流。它有两个招牌：一是远程遥控，IM 机器人把任务派给本机的 agent，人在手机/群里收进度；二是双引擎，内置 AI SDK 引擎之外，可选把文件编辑、终端命令、git 操作按需交给 Claude Code CLI 引擎执行，用成熟 agent 的力，补自己引擎的短。它是中文社区里知名度最高的 agent 桌面客户端之一。

## 9.2 核心功能

- **17+ 模型提供商**：Anthropic、OpenRouter、Bedrock、Vertex、GLM、Kimi、Ollama、LiteLLM 等。桌面客户端把「换模型」做成了下拉菜单。
- **MCP 支持 + skills 市场**：stdio / SSE / HTTP 传输；skills 可安装、可分享。
- **会话暂停 / 恢复、checkpoint 回滚**：一条会话可以暂停（挂起状态保存），也可以回滚到历史 checkpoint。「改坏了」一键回到改之前。源码层面，回滚是纯内存快照（`src/lib/file-checkpoint.ts`，每会话栈上限 20，修改前存原文），刻意不用 git。
- **双会话分屏**：两个会话并排对照，一个在改，一个在问。
- **远程遥控**：Telegram / 飞书 / Discord / QQ / 微信。把任务发给机器人，agent 在本机干活，进度推回聊天窗口。这是它最出圈的差异化能力。
- **双 agent 引擎**（v0.48.0 起）：AI SDK 引擎处理对话与推理；Claude Code CLI 引擎按需接管文件编辑 / 终端命令 / git 操作。
- **生成式 UI**、cron 定时任务调度、用量统计。

## 9.3 源码解剖

### 目录结构

```
electron/main.ts              Electron 主进程入口（约 2800 行）
src/app/                      Next.js App Router：既是 React 渲染层，也是全部后端（src/app/api/**/route.ts）
src/lib/                      服务端核心：db.ts（6249 行）、claude-client.ts（3664 行）、
                              agent-loop.ts、runtime/、bridge/、file-checkpoint.ts
src/hooks/useSSEStream.ts     UI 层的 SSE 事件流解析
```

打包后，Next.js 的 standalone 产物（`resources/standalone/server.js`）由 Electron 主进程 fork 运行。

### 入口与双引擎架构

Electron 入口在 `electron/main.ts`：`startServer()`（main.ts:918）用 `utilityProcess.fork(serverPath)` 拉起内嵌的 Next.js standalone 服务，`CLAUDE_GUI_DATA_DIR` 指向 `~/.codepilot`。端口从固定段轮询（main.ts:795）：

```ts
const STABLE_PORTS = [47823, 47823+1, ...];   // [47823..47830]
async function startServerOnStablePort(): Promise<number> {
  /* 逐个尝试，waitForServer 轮询 /api/health */
}
```

「双引擎」在代码里是 `runtime/registry.ts` 的运行时解析：`src/app/api/chat/route.ts:759` 调 `streamClaude()`（claude-client.ts），经 `resolveRuntime()`（结合会话的 `runtime_pin`）分流：

| 运行时 | 实现文件 | 机制 |
|---|---|---|
| `native` | `runtime/native-runtime.ts` → `agent-loop.ts` | Vercel AI SDK `streamText()` 手写 while 循环，每步拦截做权限与持久化 |
| `claude-code-sdk` | `runtime/sdk-runtime.ts` → claude-client.ts:934 | `@anthropic-ai/claude-agent-sdk` 的 `query()`，spawn 系统里的 claude CLI 子进程 |
| `codex_runtime` | `src/lib/codex/` | 独立运行时 |

```mermaid
flowchart TD
    A["UI 消息<br/>MessageInput"] --> B["POST /api/chat<br/>route.ts"]
    B --> C["streamClaude<br/>claude-client.ts"]
    C --> D["resolveRuntime<br/>runtime/registry.ts<br/>按会话 runtime_pin 分流"]
    D --> E{"运行时?"}
    E -->|"native"| F["agent-loop.ts<br/>streamText 手写循环<br/>权限 + 持久化每步拦截"]
    E -->|"claude-code-sdk"| G["SDK query()<br/>spawn 系统 claude CLI<br/>事件经迭代器回传"]
    E -->|"codex_runtime"| H["src/lib/codex/"]
    F --> I["builtin-tools + mcp-tool-adapter<br/>permission-checker 把关"]
    G --> J["工具在 claude CLI 子进程内执行"]
    I --> K["SSE 事件流回渲染层"]
    J --> K
    H --> K
    K --> L["useSSEStream.ts → MessageList"]
```

没有 UI 消费方时（后台任务、cron 调度）走同一链路，由 `headless-claude.ts` 包装。

### 核心机制源码落点

- **checkpoint 回滚**：`file-checkpoint.ts` 纯内存快照栈（每会话上限 20 个，修改文件前存原文），`restoreCheckpoint` 明确不用 `git checkout`；`agent-loop.ts:362` 在用户轮开始时创建 checkpoint；API 在 `src/app/api/chat/rewind/route.ts:58`。
- **暂停/恢复**：`src/app/api/chat/interrupt/route.ts` 对三个运行时 fan-out（native 用 AbortController / codex 中断 turn / SDK 用 `conversation.interrupt()`）；恢复靠 `chat_sessions.sdk_session_id` 映射到 `queryOptions.resume`（claude-client.ts:1859），工作目录丢失或失败时回退新会话（1830-1843）。没有独立的「暂停持久化」机制，暂停就是中断 + resume。
- **远程遥控**：`src/lib/bridge/`。`bridge-manager.ts:263` 按设置启停适配器，`conversation-engine.ts` 对入站 IM 消息调 `streamClaude()` 并落库回传；适配器在 `bridge/adapters/`（telegram / feishu / weixin / qq / discord），另有独立 `telegram-bot.ts` 任务通知模块。

### 会话与状态

`better-sqlite3` + `PRAGMA journal_mode = WAL`（db.ts:168），库文件 `~/.codepilot/codepilot.db`。表结构（db.ts:190-467）覆盖会话与消息（`chat_sessions` 含 `sdk_session_id`、`runtime_pin`；`messages` 含 `stream_status`）、子代理运行记录（`subagent_runs`、`subagent_run_events`）、渠道消息（`channel_*` 系列，桥接去重与审计）。

### 端到端代码路径

```mermaid
sequenceDiagram
    participant UI as MessageInput / useSSEStream
    participant API as /api/chat route.ts
    participant CC as claude-client.ts
    participant RT as runtime/registry.ts
    participant AG as agent-loop.ts (native)
    participant DB as SQLite (WAL)

    UI->>API: fetch POST /api/chat
    API->>API: 校验 / 权限模式 / 上下文组装 / 持久化消息
    API->>CC: streamClaude({...}) :759
    CC->>RT: resolveRuntime()（runtime_pin 分流）
    RT-->>CC: native | claude-code-sdk | codex
    CC->>AG: runtime.stream() → runAgentLoop
    AG->>AG: assembleTools → streamText 循环
    AG->>AG: 工具执行（builtin / mcp / permission-checker）
    AG-->>API: SSE 事件流（text / tool_use / tool_result / done）
    API->>DB: 落库
    API-->>UI: SSE 事件 → 渲染
```

1. UI：`MessageInput` → `src/hooks/useSSEStream.ts` fetch POST `/api/chat`
2. `src/app/api/chat/route.ts`：校验、权限模式、上下文组装、持久化用户消息
3. 同文件 :759 `streamClaude()` → `claude-client.ts` → `resolveRuntime()` → `runtime.stream()`
4a. native：`agent-loop.ts` `runAgentLoop` → `assembleTools`（`agent-tools.ts`）→ `streamText` 循环 → 工具经 `src/lib/builtin-tools/` 与 `mcp-tool-adapter.ts` 执行，权限在 `permission-checker.ts`
4b. sdk：`streamClaudeSdk` → `query()`，工具在 claude CLI 子进程内执行，事件经 conversation 迭代器回传
5. SSE 事件流（text / tool_use / tool_result / status / done）回渲染层，route 落库，`useSSEStream.ts` 解析，MessageList 渲染

### 关键文件表

| 路径 | 职责 |
|---|---|
| `electron/main.ts` | Electron 入口：fork standalone 服务、稳定端口、托盘/通知 |
| `src/app/api/chat/route.ts` | 聊天 API：校验 + 组装 + 调 streamClaude |
| `src/lib/claude-client.ts` | 引擎总闸 streamClaude + SDK query() 实现 |
| `src/lib/agent-loop.ts` | native 引擎（AI SDK streamText 手写循环） |
| `src/lib/runtime/registry.ts` | 运行时注册/解析（native / sdk / codex） |
| `src/lib/db.ts` | SQLite(WAL) 会话库与全部表结构 |
| `src/lib/file-checkpoint.ts` | rewind 快照与回滚 |
| `src/lib/bridge/` | 远程遥控（TG/飞书/微信/QQ/Discord 适配器） |
| `src/lib/headless-claude.ts` | 无 SSE 消费方的 streamClaude 包装 |
| `src/hooks/useSSEStream.ts` | 前端 SSE 事件流解析 |

## 9.4 它不适合什么

- **纯终端工作流用户**：它是桌面应用，SSH 场景、弱终端环境无从谈起。
- **对许可证敏感的组织**：BSL-1.1 在 2029 年前不是纯开源（source-available），商用需核对条款。
- **想要「严格沙箱 + 无人值守」的用户**：它的权限控制依赖 permission-checker 与 Claude Code CLI 引擎的按需审批，不是 codex 式的环境隔离。
- **深度自托管偏好者**：桌面壳 + 本地服务 + IM 桥的架构里，遥控链路经过第三方 IM 平台。

## 9.5 快速上手

```bash
# 桌面应用：官网/仓库 Release 下载安装包（macOS / Windows / Linux）
# 打开后：配置模型提供商 API key → 新建会话开聊
# 远程遥控：在设置里绑定 Telegram / 飞书 / QQ / Discord bot
```

## 9.6 本章小结

CodePilot 展示了桌面派的生存逻辑：不跟终端派比谁更能打，比谁更好用、更好摸、更无处不在。GUI 管看与点，双引擎管动手能力，IM 遥控管人在别处。源码里最有意思的细节是 checkpoint：它刻意用内存快照栈而不是 git，因为「回到改之前」是会话级的回滚，不需要把 git 历史也搅进来。它和 deepchat 一起提示了一个趋势：2026 年的桌面 agent 客户端越来越像 agent 的遥控器，而不是 agent 本身。

<div class="chap-meta">
<b>下一章</b>第十章 · deepchat —— 桌面客户端 + ACP 编码 agent + tape 式会话记录
</div>
