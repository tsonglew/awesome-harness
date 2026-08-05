# Chapter 2 · Anatomy of a Harness

> Take apart any agent harness and you'll find four pieces: a "loop" (the agent loop), a pair of "hands" (the tool system), a set of "brakes" (permissions & sandbox), and a "memory" (context & sessions). This chapter establishes the common anatomy framework used throughout the book.

## 2.1 The Agent Loop: The Heart

The runtime core of every harness can be compressed into the same pseudocode:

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

The engineering differences between the ten projects all hide in the details of this loop. Rendered as a diagram, the pseudocode above is the heart of every harness:

```mermaid
flowchart LR
    U["User input"] --> S{"Session state<br/>system + messages"}
    S --> M["Model turn"]
    M -->|"Final answer"| V{"Task acceptance<br/>some have a separate judge"}
    M -->|"Tool call"| T["Run tool<br/>read file / run command / search"]
    T --> R["Feed result back into context"]
    R --> C{"Context too large?"}
    C -->|"Yes"| CP["Compact / checkpoint / archive"]
    C -->|"No"| S
    CP --> S
    V -->|"Passed"| DONE["Task done"]
    V -->|"Not passed"| S
```

- **The shape of a model turn**: codex and grok-build use native streaming (`streaming-json` is available for CI to parse); opencode uses the Vercel AI SDK to abstract away provider differences; pi's `pi-ai` package unifies the API dialects of 20+ providers.
- **Acceptance logic**: most harnesses treat "the model says it's done" as done; MiMo-Code brings in an independent judge model to re-check the `/goal` completion criteria, guarding against "premature optimistic wrap-up". This is the key to stability on 200-step long tasks.
- **Failure handling**: how a failed tool call (non-zero exit code, missing file) is fed back, and whether it is retried, decides a long task's survival rate.

## 2.2 The Tool System: The Hands

### The Core Tool Set

Built-in tools are highly homogeneous; at the core there are four:

| Tool | Purpose | Risk |
|---|---|---|
| Read file / read directory | Understand code | Low |
| Write file / edit file | Modify code | Medium |
| Run command (bash) | Run tests, install dependencies | High: commands are the main way an agent causes damage |
| Search (grep, semantic search, LSP lookup) | Locate relevant code | Low |

Parts of grok-build's and opencode's tool code were ported between the two projects. pi goes the opposite way: **only** these four tools, not one more (Chapter 8 explains why).

### How Tools Are Defined

Modern harnesses describe tools with **JSON Schema** (name, parameters, description), and the model emits schema-conforming call requests directly in a turn. The difference lies in the description text: how well that text is written directly decides whether the model uses the tool — and uses it accurately. Projects invest as much effort in tool documentation as in the implementation itself.

### External Tools: MCP

MCP (Model Context Protocol) lets a harness load arbitrary third-party tool servers (three transports: HTTP / stdio / SSE, with OAuth authentication). Eight of the ten projects support MCP natively; the exceptions are pi (deliberately without it) and multica (it manages "agents with MCP" rather than consuming MCP itself).

## 2.3 The Permission Layer: The Brakes

Ordered by "default trust level" from loose to strict, the ten projects line up on a spectrum:

```
默认信任 ←———————————————————————————→ 默认怀疑
  pi       CodePilot/deepchat   opencode    grok-build    codex
 (无审批)   (桌面客户端,按需)   (allow/deny) (Plan Mode+审批) (沙箱+三级审批)
```

Three typical designs:

1. **Tiered approval modes** (codex is the most typical): `suggest` (read-only, proposes first) → `auto-edit` (may edit files) → `full-auto` (fully automatic). The user picks a mode based on task risk, rather than the agent asking at every step.
2. **Plan mode** (grok-build, opencode, and MiMo-Code's plan mode): write operations are disabled entirely until the "plan is approved". See the plan first; get the go-ahead, then act.
3. **AI classifier gating**: kimi-code uses lifecycle hooks to intercept dangerous calls before they run; some implementations (such as auto-mode in the Claude Code family) use a classifier to judge whether a command is dangerous and only ask a human for the dangerous ones.

On top of all this sits a safety net: the **sandbox**. codex's sandbox goes offline and restricts filesystem access under full-auto; pi runs bare by default but offers optional whole-process container isolation (Docker / micro-VM / OpenShell policy sandbox).

## 2.4 Sessions & State: Memory

| Storage form | Examples | Characteristics |
|---|---|---|
| SQLite | opencode (session table), CodePilot (WAL), MiMo-Code (four-piece memory + FTS5 full-text search) | Structured, queryable, resumable |
| JSONL | pi (session tree) | Plain text; forkable / compactable; publishable to Hugging Face for research |
| Local files | the `AGENTS.md` / `CLAUDE.md` / `.kunx` / `.grok/` every project has | Cross-session, cross-user project-level memory |
| Config migration | codex `/import`, kimi-code auto-migration | Moves settings and sessions over from Cursor / Claude Code / older versions |

"Memory" is the most hotly contested layer of 2026. MiMo-Code's four-layer persistent memory (`MEMORY.md` long-term goals → `checkpoint.md` breakpoints → `notes.md` intermediate notes → `tasks/` progress logs), combined with its KV-cache inheritance mechanism, turns "the agent forgetting what it was doing" — the number-one killer of long-running tasks — into a systematic capability.

## 2.5 Subagents & Parallelism

Beyond the single loop, multi-agent is the standard capability of 2026, in four forms:

1. **Parallel subagents** (codex subagents v2, grok-build, MiMo-Code on-demand): the main agent hands subtasks to multiple sub-models and collects and merges the results. Parallelizable work such as code review and multi-file research benefits the most.
2. **worktree isolation** (grok-build): each subagent gets its own git worktree — file-level isolation, no stepping on each other's toes, merged as soon as it's done.
3. **Delegation graphs** (Kun's Agent Graph): the Lead Agent builds a dependency graph and delegates to restricted subagents in topological order, accepting one result before handing off to the next; a subagent's permissions only shrink, never grow.
4. **Cross-process orchestration** (multica): parallelism doesn't happen inside one harness. It dispatches tasks to multiple independent agent CLI processes and collects progress over WebSocket.

## 2.6 Cross-Project Comparison: All Ten in One Table

| Layer | codex | grok-build | opencode | kimi-code | MiMo-Code | pi | CodePilot | deepchat | Kun | multica |
|---|---|---|---|---|---|---|---|---|---|---|
| Interaction | CLI | Full-screen TUI | TUI+desktop | TUI | TUI | TUI | Desktop | Desktop | GUI+TUI | Web |
| Loop | Rust | Rust | Go→TS | TS | TS | TS (dual-engine) | TS (ACP) | TS | Go (orchestration) |
| Permissions | Sandbox+tiered | Plan+approval | allow/deny | hooks | opencode family | None (optional container) | On demand | — | Approval | Delegation |
| Memory | Thread history | Stateful sessions | SQLite | Local storage | **Four-layer+KV** | JSONL tree | SQLite+checkpoint | tape | Compaction/goals | issue+skill |
| Parallelism | Subagents | Subagents+worktree | build/plan | Subagents | on-demand | None | — | — | Agent Graph | Squads |

For details, see the feature matrix in Chapter 13; for each project's story, see the ten chapters in Parts 2–4.

<div class="chap-meta">
<b>Next chapter</b>Part 2 · Terminal-Native — six projects take the stage one by one, starting with codex
</div>
