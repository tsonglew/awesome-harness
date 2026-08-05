# Chapter 1 · What Is an Agent Harness

> An Agent Harness (agent framework / scaffold) is the engineering shell that drives a large language model to complete real tasks: model calls, tool definition and execution, context assembly, permission control, and session & checkpoint management are all its job. The model is the brain; the harness is the body. Without a body, the brain can only spin in circles inside a chat box.

## 1.1 One-Line Definition

An agent harness is a runtime built around the "model ↔ tool" loop. Every time the model outputs "I want to read this file" or "I want to run this command", the harness turns that sentence into a real system call and feeds the result back to the model — over and over, until the task is done. Model vendors only provide the ability to "reason once"; what stitches together "reason many times, and actually take action every time" is the harness.

## 1.2 What It Is NOT

Let's draw the boundaries first:

- **It is not the model itself.** Most harnesses neither train nor host models; they call other vendors' models through APIs. That is why "model support" has become a core competitive dimension.
- **It is not a chat application.** Chat apps treat conversation as the destination; a harness treats conversation as a means — the destination is file changes, command execution, and verifiable output.
- **It is not an IDE plugin.** Plugins embed themselves in an editor; a harness is itself an executable working environment, and editors (such as Zed, JetBrains) plug into the harness the other way around, through **ACP** (Agent Client Protocol).
- **It is not CI/CD.** Pipelines are deterministic; a harness is probabilistic — running the same instruction twice can take completely different paths. That is exactly why it needs permission approvals and sandboxes.

## 1.3 The Shared Six-Layer Architecture

Dissecting the ten projects reveals that — whatever the form, CLI, TUI, desktop GUI, or web platform — they all share the same six-layer skeleton:

```mermaid
flowchart TB
    I1["① Interaction layer<br/>CLI / TUI / desktop GUI / Web — human talks to agent"] --> S1["② Session layer<br/>message history, persistence, resume, checkpoint, import/export"]
    S1 --> L1["③ Loop layer<br/>Agent loop: plan → tool call → observe → re-plan"]
    L1 --> T1["④ Tool layer<br/>file read/write / command execution / search + MCP external tools"]
    T1 --> P1["⑤ Permission layer<br/>approval modes, sandbox, hooks gating, plan mode"]
    P1 --> E1["⑥ Extension layer<br/>MCP / Skills / plugins / subagents / workflow scripts"]
```

- **① Interaction layer** decides the product form: pure terminal (codex), full-screen TUI (grok-build), TUI plus desktop (opencode), desktop-only (CodePilot, deepchat), GUI + TUI (Kun), web platform (multica).
- **② Session layer** is the bookmark: close the session and pick it up again with `--resume` next time. Storage backends range from SQLite (opencode, CodePilot) to JSONL (pi).
- **③ Loop layer** is the heart, and implementations are largely alike: the model emits a tool call → the executor runs it → the result is fed back into context → next round. The differences hide in the details: multi-turn budget management, failure retries, compaction strategies.
- **④ Tool layer** is the hands. The core tool set (read/write files, run commands, search) is highly homogeneous; the differences come from external tool protocols like MCP (Model Context Protocol), which let a harness borrow arbitrary third-party tools.
- **⑤ Permission layer** is the watershed: some default to fully automatic, some ask about everything, some use an AI classifier to judge dangerous commands. Differences in security philosophy often decide whether a harness can get into an enterprise.
- **⑥ Extension layer** decides the ecosystem: Skills (prompt as capability), plugins, parallel subagents, hooks (attaching custom logic to lifecycle events). This is the dividing line between "users" and "tinkerers".

## 1.4 Why They're Converging

After 2025, harness feature lists converged heavily: everyone has a TUI, everyone supports MCP, everyone has approvals, and everyone talks about AGENTS.md. There are three reasons:

1. **Competitive convergence**: Claude Code, as the first mover, defined a lot of user habits (AGENTS.md project instructions, the `.claude/` directory layout). Latecomers chose to stay compatible with the ecosystem rather than reinvent it, to lower migration costs. grok-build even reads `CLAUDE.md` and `.claude/` directly with zero configuration.
2. **Protocol standardization**: MCP standardized tool integration, ACP standardized IDE integration, and LLMs.txt standardized the "site index for AI". Once the protocol layer is standardized, differences can only move inward (loop layer, permission layer, memory layer).
3. **The sandbox effect**: open source lets good designs spread fast. MiMo-Code forked opencode, and parts of grok-build's tools were ported directly from codex and opencode. Code flows between projects, so features naturally converge.

## 1.5 Where the Real Differences Are

The skeleton is the same; the differences concentrate on four points:

| Difference | The two ends of the spectrum |
|---|---|
| Security philosophy | codex (sandboxed by default, offline full-auto) ↔ pi (no permission system, direct execution) |
| Memory strategy | MiMo-Code (four-layer memory + checkpoint subagents) ↔ codex (context as memory) |
| Interaction form | pure terminal (codex) ↔ desktop GUI (CodePilot, deepchat) ↔ web platform (multica) |
| Task model | single agent, single session ↔ parallel subagents ↔ Agent Graph delegation ↔ platform orchestrating multiple agents |

The next chapter dissects the internal structure of this "body"; after that, the ten projects take the stage one by one.

<div class="chap-meta">
<b>Next chapter</b>Chapter 2 · Anatomy of a Harness — a cross-project perspective on the agent loop, tool system, permission model, and state storage
</div>
