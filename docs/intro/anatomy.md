# 第二章 · 解剖一个 Harness

> 把任意一个 agent harness 拆开，你会得到四件套：一个「循环」（agent loop）、一套「手」（工具系统）、一副「刹车」（权限与沙箱）、一个「记忆」（上下文与会话）。本章建立全书的通用解剖框架。

## 2.1 Agent Loop：心脏

所有 harness 的运行时核心都可以压缩成同一个伪代码：

```python
session = [system_prompt, *messages]      # 会话状态：系统提示词 + 消息历史

while not task_done:
    reply = model.turn(session)           # ① 模型输出：文本 或 工具调用
    if reply.is_final_answer:
        task_done = verify(reply)         # ② 任务验收（部分实现有独立 judge）
        break
    result = execute(reply.tool_call)     # ③ 执行工具：读文件 / 跑命令 / 搜索
    session.append(result)                # ④ 观察结果拼回上下文，进入下一轮
    if context_too_large:
        session = compact(session)        # ⑤ 上下文管理：压缩 / checkpoint / 归档
```

十家的工程差异都藏在这个循环的细节里。把上面这段伪代码画成图，就是所有 harness 的心脏：

```mermaid
flowchart LR
    U["用户输入"] --> S{"会话状态<br/>system + messages"}
    S --> M["模型 turn"]
    M -->|"最终回答"| V{"任务验收<br/>部分实现有独立 judge"}
    M -->|"工具调用"| T["执行工具<br/>读文件 / 跑命令 / 搜索"]
    T --> R["观察结果拼回上下文"]
    R --> C{"上下文过大?"}
    C -->|"是"| CP["压缩 / checkpoint / 归档"]
    C -->|"否"| S
    CP --> S
    V -->|"通过"| DONE["任务完成"]
    V -->|"未通过"| S
```

- **模型 turn 的形态**：codex、grok-build 走原生流式（streaming-json 可供 CI 解析）；opencode 用 Vercel AI SDK 抽象掉各家差异；pi 的 `pi-ai` 包则统一了 20+ 提供商的 API 方言。
- **验收逻辑**：多数 harness 把「模型说做完了」当作完成；MiMo-Code 引入了独立的 judge 模型复核 `/goal` 完成条件，防止「过早乐观收尾」。这是 200 步长任务的稳定性关键。
- **失败处理**：工具调用失败（命令退出码非零、文件不存在）如何反馈、是否重试，决定了长任务的生存率。

## 2.2 工具系统：手

### 核心工具集

内置工具高度同质化，本质是四个：

| 工具 | 作用 | 风险 |
|---|---|---|
| 读文件 / 读目录 | 理解代码 | 低 |
| 写文件 / 编辑文件 | 修改代码 | 中 |
| 执行命令（bash） | 运行测试、安装依赖 | 高：命令是 agent 造成破坏的主要途径 |
| 搜索（grep、语义检索、LSP 定位） | 定位相关代码 | 低 |

grok-build 与 opencode 的部分工具代码互相移植。pi 反其道而行，**只有**这四个工具，一个不多（第八章详解其理由）。

### 工具定义方式

现代 harness 用 **JSON Schema** 描述工具（名称、参数、说明），模型在 turn 中直接产出符合 schema 的调用请求。差异在工具的描述文本：这段描述写得好不好，直接决定模型会不会用、用得准不准。各家在工具文档上花的功夫不亚于实现本身。

### 外部工具：MCP

MCP（Model Context Protocol）让 harness 可以加载任意第三方工具服务器（HTTP / stdio / SSE 三种传输，OAuth 认证）。十个项目里八个原生支持 MCP；例外的是 pi（刻意不带）与 multica（它管理的是「带 MCP 的 agent」，自己不消费 MCP）。

## 2.3 权限层：刹车

按「默认信任程度」从松到紧，十家可以排成一条光谱：

```
默认信任 ←———————————————————————————→ 默认怀疑
  pi       CodePilot/deepchat   opencode    grok-build    codex
 (无审批)   (桌面客户端,按需)   (allow/deny) (Plan Mode+审批) (沙箱+三级审批)
```

三种典型设计：

1. **审批模式分级**（codex 最典型）：`suggest`（只读，先给提案）→ `auto-edit`（允许改文件）→ `full-auto`（全自动）。用户按任务风险选择模式，而不是让 agent 每步都问。
2. **计划模式**（grok-build、opencode、MiMo-Code 的 plan 模式）：写操作在「计划获批」之前整体禁用。先看方案，再放行动手。
3. **AI 分类器门控**：kimi-code 用生命周期 hooks 在危险调用前拦截；部分实现（如 Claude Code 系的 auto-mode）用分类器判断命令是否危险，只对危险命令要人。

这之外还有一层兜底：**沙箱**。codex 的沙箱在 full-auto 下断网并限制文件系统访问范围；pi 默认裸奔，但提供了可选的整进程容器隔离（Docker / micro-VM / OpenShell 策略沙箱）。

## 2.4 会话与状态：记忆

| 存储形态 | 代表 | 特点 |
|---|---|---|
| SQLite | opencode（会话表）、CodePilot（WAL）、MiMo-Code（记忆四件套 + FTS5 全文检索） | 结构化、可查询、可恢复 |
| JSONL | pi（会话树） | 纯文本、可 fork / compact、可发布到 Hugging Face 供研究 |
| 本地文件 | 各家都有的 `AGENTS.md` / `CLAUDE.md` / `.kunx` / `.grok/` | 跨会话、跨用户的项目级记忆 |
| 配置迁移 | codex `/import`、kimi-code 自动迁移 | 从 Cursor / Claude Code / 旧版本把设置与会话搬过来 |

「记忆」是 2026 年竞争最激烈的一层。MiMo-Code 的四层持久记忆（`MEMORY.md` 长期目标 → `checkpoint.md` 断点 → `notes.md` 中间笔记 → `tasks/` 进度日志）与 KV-cache 继承机制，把「agent 忘记自己在干什么」这个长程任务头号杀手做成了系统能力。

## 2.5 子代理与并行

单循环之外，多代理是 2026 年的标配能力，有四种形态：

1. **并行子代理**（codex subagents v2、grok-build、MiMo-Code on-demand）：主代理把子任务派给多个子模型，结果回收合并。代码审查、多文件调研这类可并行任务收益最大。
2. **worktree 隔离**（grok-build）：每个子代理一个 git worktree，文件级隔离，互不踩踏，完成即 merge。
3. **委派图**（Kun 的 Agent Graph）：Lead Agent 建依赖图，按拓扑委派受限子代理，验收一个再接力下一个，子代理权限只减不增。
4. **跨进程编排**（multica）：不在一个 harness 里并行。它把任务派给多个独立的 agent CLI 进程，用 WebSocket 收集进度。

## 2.6 横向透视：十家一表

| 层 | codex | grok-build | opencode | kimi-code | MiMo-Code | pi | CodePilot | deepchat | Kun | multica |
|---|---|---|---|---|---|---|---|---|---|---|
| 交互 | CLI | 全屏 TUI | TUI+桌面 | TUI | TUI | TUI | 桌面 | 桌面 | GUI+TUI | Web |
| 循环 | Rust | Rust | Go→TS | TS | TS | TS | TS(双引擎) | TS(ACP) | TS | Go(编排) |
| 权限 | 沙箱+三级 | Plan+审批 | allow/deny | hooks | opencode 系 | 无(可选容器) | 按需 | — | 审批 | 委托 |
| 记忆 | 线程历史 | 有状态会话 | SQLite | 本地存储 | **四层+KV** | JSONL 树 | SQLite+checkpoint | tape | 压缩/目标 | issue+skill |
| 并行 | 子代理 | 子代理+worktree | build/plan | 子代理 | on-demand | 无 | — | — | Agent Graph | Squads |

细节见第十三章特性矩阵，各家故事见第二至四篇的十章。

<div class="chap-meta">
<b>下一章</b>第二篇 · 终端原生派 —— 从 codex 开始，六家逐一登台
</div>
