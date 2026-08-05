# 第十二章 · multica

> 开源的「托管 agent 平台」：把编码 agent 变成真正的队友，像给同事派 issue 一样把任务派给 Claude Code、Codex 等 agent CLI 执行。它不实现 agent 本身，而是做 agent 之上的任务分发与协作中层（类 Jira for agents）。

<div class="chap-meta">
<b>仓库</b> github.com/multica-ai/multica · <b>作者</b> multica-ai（Jiayuan "JY" Zhang 创建） · <b>语言</b> Go 后端 + Next.js 前端 · <b>许可证</b> 自托管开源 + 商用附加条款 · <b>stars</b> ≈ 44k（2026-08） · <b>主页</b> multica.ai · <b>源码分析基线</b> commit c6c3be5
</div>

## 12.1 项目概况

前面九章的 harness 都在解决「一个 agent 怎么把活干好」；multica 问的是另一个问题：「一队 agent 怎么协作」。它的模型很朴素：把任务当成 issue，把 agent CLI 当成接单的同事。enqueue（派单）→ claim（接单）→ start（开工）→ complete/fail（交付/失败），全程有进度流、有评论、有 blocker 上报。它驱动 Claude Code、Codex、OpenCode、OpenClaw、Hermes、Gemini、Cursor Agent、Kimi 等 13+ 种 agent CLI，自带零个模型，纯粹调度。44k stars 说明「agent 也需要管理学」是个真需求。

## 12.2 核心功能

- **Workspace 隔离**：不同项目 / 团队分工作区，互不干扰。
- **Agent 一等公民**：每个 agent CLI 是平台里的「成员」，能接单、报告进度、上报 blocker、在任务下评论。
- **issue 全生命周期**：enqueue → claim → start → complete/fail 的状态机 + WebSocket 实时进度流。任务进行到哪里，平台实时可见。
- **Runtime 守护进程**：本地 daemon 自动探测机器上可用的 agent CLI，接单后拉起执行。执行发生在你的机器上（也可配云实例）。
- **Skills**：成功的解决方案沉淀为可复用、版本化、可共享的 SKILL.md。团队的集体经验资产化。
- **Squads**：Lead agent 路由分工，一个 lead 把 issue 拆给多个 agent，像一个小组长。
- **Autopilots**：cron / webhook 定时派单。「每天早上让 agent 跑一遍依赖审计」这类例行任务自动化。

## 12.3 源码解剖

### 目录结构

```
server/                    Go 后端
  cmd/server/              API 服务（main + Chi 路由）
  cmd/multica/             CLI（daemon 子命令）
  internal/{handler,service,daemon,dispatch,scheduler,realtime,daemonws,skill,events,storage}
  pkg/{agent,protocol,db,llm,skillbundle}
  migrations/              254 个 SQL 迁移（含表结构 CHECK 约束）
apps/web                   Next.js 前端（[workspaceSlug] 路由）
```

### 入口与任务状态机

Chi 路由在 `server/cmd/server/router.go` 的 `NewRouterWithOptions`（`/ws` 浏览器 WebSocket、`/api/webhooks/autopilots/{token}`、`/tasks/claim|start|progress|complete|fail` 等，router.go:745-876）。

issue 状态机不是代码里的枚举，而是数据库层的 CHECK 约束（`server/migrations/001_init.up.sql:132`）：

```sql
status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'dispatched', 'running', 'completed', 'failed', 'cancelled'))
```

```mermaid
flowchart LR
    Q["queued<br/>入队"] -->|"ClaimAgentTask<br/>FOR UPDATE SKIP LOCKED"| D["dispatched<br/>daemon 接单"]
    D -->|"StartAgentTask"| R["running<br/>agent 执行中"]
    R -->|"CompleteAgentTask"| C["completed"]
    R -->|"FailAgentTask"| F["failed"]
    R -->|"取消"| X["cancelled"]
    F -->|"重试（lease/retry 迁移 055）"| Q
    C --> SK["SKILL.md 沉淀<br/>skill_create.go"]
```

状态转移由 SQLC 生成的原子查询实现：`server/pkg/db/queries/agent.sql` 的 `ClaimAgentTask`（queued→dispatched，`FOR UPDATE SKIP LOCKED` + 同 issue/agent 串行化）、`StartAgentTask`、`CompleteAgentTask`、`FailAgentTask`；`055_task_lease_and_retry` 迁移又加了 lease/retry 机制。对应事件常量在 `server/pkg/protocol/events.go:33-41`（`task:queued / dispatch / running / progress / completed / failed / cancelled`）。

### Runtime 守护进程：怎么拉起一个 agent CLI

daemon 入口 `server/cmd/multica/cmd_daemon.go`（注释原文："polls for tasks and executes them using local agent CLIs (Claude, Codex)"）→ `internal/daemon/daemon.go` `Daemon.Run()` → `runTask`（:4761）→ `pkg/agent.New(agentType, cfg)` 选后端 → 各后端用 `exec.CommandContext(ctx, execPath, args...)` 拉起 CLI（`pkg/agent/claude.go:73`、`codex.go:946`）。

探测已装 CLI：`daemon/agents_probe.go` 的 `probeAgentCLIs`（`MULTICA_CLAUDE_PATH` / `MULTICA_CODEX_PATH` 等 env + `exec.LookPath` 探测 10 余种 CLI）。

输出解析：CLI 的 stdout 经 `pkg/agent/stream_scanner.go` 逐行扫描，`stream_json_result.go` 解析 stream-json 输出。「编排别人」的工程成本都在这层兼容上。

### 进度与实时推送

daemon 回传进度 → `handler/daemon.go` `ReportTaskProgress` → `service/task.go` `ReportProgress` → `Bus.Publish(EventTaskProgress)` → `cmd/server/listeners.go` `SubscribeAll` → realtime hub → 浏览器 `/ws`。daemon 唤醒走独立通道 `server/internal/daemonws/hub.go`（daemon 控制连接，`NotifyTaskAvailable` 唤醒空闲 daemon）。

### Skills、Squads、Autopilots

- **Skills**：`handler/skill_create.go` 保留 SKILL.md 原文，`internal/skill/frontmatter.go` `ParseSkillFrontmatter` 解析 frontmatter（与前端 `packages/core/skills/frontmatter.ts` 同一套规则）；分发到 daemon 用 `ensureTaskSkillBundles` + `pkg/skillbundle`。一个勘误：**本书第一版写的「pgvector 语义检索」查无此码**——本地 skill 搜索实际是 `LOWER(col) LIKE '%pattern%'` + pg_trgm GIN 索引（`handler/search.go`），而 `SearchSkills` 查的是外部 ClawHub。
- **Squads**：`handler/squad.go`（`CreateSquad` 要求 leader_id）、`handler/squad_briefing.go`（`buildSquadLeaderBriefing` / `buildSquadRoster`）、`service/task.go` 的 `EnqueueTaskForSquadLeader`（:1116，`enqueueMentionTask(..., isLeader=true)`）。
- **Autopilots**：cron 派单在 `scheduler/jobs_autopilot.go`（经 `sys_cron_executions` 租约防重）；webhook 派单在 `handler/autopilot_webhook.go`（签名校验 + dedupe key）；核心逻辑 `service/autopilot.go` → `EnqueueTaskForIssue` / `EnqueueTaskForSquadLeader`。

### 会话与状态

关键表：`agent_task_queue`（任务状态机）、`issue`（001:58，状态 `backlog/todo/in_progress/in_review/done/blocked/cancelled`）、`agent`、`agent_runtime`（`runtime_mode local/cloud`、`status online/offline`、`daemon_id`）、`daemon_pairing_session`、`skill`/`skill_file`/`agent_skill`、`autopilot`/`autopilot_run`、`squad`、`sys_cron_executions`、`task_session`。daemon 在线状态由 `DaemonRegister`/`DaemonHeartbeat`（handler/daemon.go:380,933）写入 `agent_runtime`。

### 端到端代码路径

```mermaid
sequenceDiagram
    participant W as "Webhook / UI"
    participant SVC as "service/task.go"
    participant BUS as "events.Bus"
    participant DAEMON as "daemon（本机）"
    participant CLI as "agent CLI"
    participant WS as "realtime hub"

    W->>SVC: EnqueueTaskForIssue（写 queued）
    SVC->>BUS: NotifyTaskEnqueued
    BUS->>DAEMON: daemon:task_available（daemonws 通道）
    DAEMON->>SVC: POST /tasks/claim（ClaimAgentTask，SKIP LOCKED）
    DAEMON->>CLI: exec.CommandContext 拉起 CLI（claude.go:73）
    CLI-->>DAEMON: stdout 流（stream_scanner.go 逐行解析）
    DAEMON->>SVC: StartTask / ReportProgress
    SVC->>BUS: EventTaskProgress
    BUS->>WS: 浏览器 /ws 实时进度
    CLI-->>DAEMON: 退出（成功/失败）
    DAEMON->>SVC: CompleteTask / FailTask
    SVC-->>WS: task:completed / task:failed
```

1. 派单：`handler/autopilot_webhook.go` `HandleAutopilotWebhook`（或 `handler/issue_trigger.go`）→ `service/task.go` `EnqueueTaskForIssue`（写 queued）→ `NotifyTaskEnqueued` → `daemonws/notifier.go` 推 `daemon:task_available`
2. daemon 拉起：`cmd/multica/cmd_daemon.go` → `daemon/daemon.go` `Run()` → `client.go` `ClaimTasks`（POST `/tasks/claim` → SQL `ClaimAgentTask`）→ `runTask` → `pkg/agent/claude.go` `Execute`（`exec.CommandContext`）
3. 进度回传：`stream_scanner.go` 解析输出 → `client.go` `StartTask` / `ReportProgress` → `handler/daemon.go` → `service/task.go` `Bus.Publish(EventTaskProgress)` → realtime hub → 浏览器 `/ws`
4. 完成：agent 退出 → `client.go` `CompleteTask` / `FailTask` → SQL `CompleteAgentTask` / `FailAgentTask` → `task:completed` / `task:failed` 广播

### 关键文件表

| 路径 | 职责 |
|---|---|
| `server/cmd/server/router.go` | Chi 路由挂载（任务 / WS / webhook） |
| `server/internal/handler/daemon.go` | daemon 注册 / 心跳 / 任务 start/progress/complete/fail |
| `server/internal/service/task.go` | 任务入队 / 状态流转 / 事件发布 |
| `server/internal/daemon/daemon.go` | daemon 主循环 + runTask |
| `server/internal/daemon/agents_probe.go` | 探测已安装 agent CLI |
| `server/pkg/agent/claude.go` 等 | `exec.CommandContext` 拉起 CLI |
| `server/pkg/agent/stream_scanner.go` | 解析 CLI 输出 |
| `server/internal/realtime/hub.go` | 浏览器 WebSocket 推送 |
| `server/internal/daemonws/hub.go` | daemon 控制通道 / 唤醒 |
| `server/internal/scheduler/jobs_autopilot.go` | cron 派单 |

## 12.4 它不适合什么

- **想直接动手干活的个人用户**：multica 是「管理多个 agent」的中层。只有一个 agent 时它徒增一层。
- **安全敏感的内网环境**：平台需要与多个 agent CLI 交互、本地 daemon 要拉起进程，权限面比单 harness 大，需自行评估部署隔离。
- **不需要协作语义的场景**：它学的是 Jira。如果你的任务没有「派单/接单/验收」的协作语义，它的价值就只是「一个漂亮的 Web 终端」。
- **与 Kun 的区别**（再强调）：Kun 的 Agent Graph 是一个 harness 内的委派（权限收窄、同一运行时）；multica 编排的是多个独立 agent 进程（各自账号、各自模型、各自配置）。前者是公司内部团队，后者是外包公司管理。

## 12.5 快速上手

```bash
# 自托管：官方 Docker 镜像
docker run -d -p 3000:3000 multica/multica   # 示意，具体镜像名见仓库
# Web 界面建 workspace → 本机装 runtime daemon → 检测到已装的 agent CLI
# 开始派单
```

## 12.6 本章小结

multica 是本书的方法论收尾：当单 agent 的能力趋同之后，竞争会向上移动到组织层，任务怎么拆、谁接单、经验怎么沉淀。源码里最漂亮的一笔是状态机的实现方式：不写在 Go 代码里，而是写在数据库 CHECK 约束里，用 `FOR UPDATE SKIP LOCKED` 保证「多个 daemon 抢同一批任务」不重不漏。它的存在也反衬出前九章的共性：它们都在解决个体能力，而 multica 在解决群体治理。这是 agent harness 演进的下一个章节。

<div class="chap-meta">
<b>下一章</b>第五篇 · 横向对比 —— 第十三章特性矩阵、第十四章选型指南
</div>
