# Appendix · Glossary

> A quick-reference dictionary of every concept in the book, grouped by theme and ordered from "protocols & interfaces" to "mechanics & design".

## Protocols & Interfaces

| Term | Full name / meaning | Notes |
|---|---|---|
| **LLM** | Large Language Model | Large language model. Harnesses only call models; they never train them. |
| **Agent** | — | A model program that autonomously plans and calls tools to complete tasks; the combined "model + loop + tools". |
| **Harness** | Agent framework / scaffold | The engineering shell that drives an agent: model calls, tool execution, context, permissions, sessions. The subject of this book. |
| **Tool** | Tool | An external capability an agent can call (read files, run commands...), usually described with JSON Schema. |
| **Tool Call** | Tool call | The structured "I want to call tool X" request the model emits in a turn. |
| **Agent Loop** | Agent loop | The iterative process of plan → tool call → observe → re-plan; the heart of an agent (see Chapter 2). |
| **Turn** | Turn | One complete input→output cycle of the model. More rounds = more turns. |
| **MCP** | Model Context Protocol | The Model Context Protocol — the standard protocol for a harness to connect to external tool servers (HTTP/stdio/SSE/OAuth). |
| **ACP** | Agent Client Protocol | The Agent Client Protocol — the standard protocol for IDEs/clients to connect to external agent engines. |
| **LLMs.txt** | — | The convention by which a site provides a documentation index for AI (this site's `/llms.txt` is exactly that). |
| **AGENTS.md / CLAUDE.md** | Project instruction file | A project-level rules file placed in the repository root that the agent must read on every startup; close to a de facto standard. |
| **Streamable HTTP** | — | One of MCP's transports (the other two: SSE, stdio). |
| **openai-compatible** | OpenAI-compatible API | An API following the OpenAI Chat Completions protocol dialect; local models (Ollama/vLLM) and many third-party services become usable "out of the box" this way. |

## Mechanics & Design

| Term | Meaning | Where it appears |
|---|---|---|
| **Checkpoint** | Checkpoint: persist the task's intermediate state to disk so it can be recovered after a crash or rollback. | codex threads, opencode SQLite, CodePilot rollback, MiMo-Code subsystem |
| **KV Cache** | Prompt caching: the model caches identical prefixes during inference; sharing the cache lets subagents "freeload" off the parent context. | MiMo-Code checkpoint subagents (Section 7.3) |
| **Compaction** | Compact the history when the context grows too large: summarize old turns while keeping the key information. | Kun, opencode and other long-session harnesses |
| **Subagent** | Subagent: a restricted agent derived from the main agent; it handles a subtask and reports the results back. | codex, grok-build, MiMo-Code, Kun (delegation) |
| **Worktree** | git worktree: multiple working directories for the same repository, with file-level isolation. | grok-build subagent isolation |
| **Sandbox** | Sandbox: an isolation mechanism that restricts the agent's runtime environment (offline, directory-limited). | codex (default under full-auto), pi (optional container) |
| **Approval Mode** | Approval modes: suggest / auto-edit / full-auto, etc.; power granted according to risk. | codex, Chapter 3 |
| **Plan Mode** | Plan mode: write operations are disabled until the plan is approved. | grok-build, opencode, MiMo-Code |
| **Hooks** | Lifecycle hooks: attach custom logic to specific events (before a command / at session start). | kimi-code gating, grok-build, Kun |
| **Skills** | Skills: reusable capabilities defined declaratively in markdown (prompt as capability). | each project's extension system |
| **Session** | Session: the collection of messages and state for one task; persistable and resumable. | every project's session layer |
| **Tape** | Tape-style session recording: a structured, replayable, resumable session model. | deepchat, Chapter 10 |
| **FTS5** | SQLite's full-text search extension. | MiMo-Code tasks/ log search |
| **pgvector** | PostgreSQL's vector search extension. | multica's skill semantic search |
| **Agent Graph** | Agent dependency graph: break a task into a graph of nodes with dependencies, and delegate subagents to execute node by node. | Kun, Chapter 11 |
| **Squad** | Squad: a division-of-labor mode where a lead agent routes issues to multiple agents. | multica |
| **Autopilot** | Autopilot: scheduled dispatching triggered by cron/webhook. | multica |
| **Workspace** | Workspace: per-project/per-team isolation unit within the platform. | multica |
| **TUI** | Text User Interface: a full-screen terminal interface (as opposed to a plain command line). | grok-build, opencode, etc. |
| **LSP** | Language Server Protocol: provides IDE-level capabilities such as go-to-definition and symbols. | opencode, 40+ languages |
| **OAuth** | Open Authorization: the login/authentication method for MCP and model platforms. | kimi-code, grok-build |
| **Judge model** | An acceptance model independent of the execution model that re-checks whether the task is truly done. | MiMo-Code `/goal` |
| **PolyForm Noncommercial** | License: free for personal/learning use; commercial use restricted. | Kun |
| **BSL-1.1** | Business Source License: source is available but commercial use is restricted by the terms; automatically converts to open source after a set date. | CodePilot (converts to Apache-2.0 in 2029) |
