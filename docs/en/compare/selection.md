# Ch.14 · Selection Guide

> No harness is the best — only the best fit. This chapter starts from "what problem are you trying to solve" and walks the decision path.

## 14.1 Decision Tree

```
What are you using an agent for?
│
├─ Working alone (single agent)
│   │
│   ├─ In a terminal → what kind of terminal do you want?
│   │   ├─ Plain, reliable, security-first ……… codex (Ch.3)
│   │   ├─ A good-looking UI, easy to read …… grok-build (Ch.4)
│   │   ├─ Vendor-agnostic, local models … opencode (Ch.5)
│   │   ├─ Kimi models / video input … kimi-code (Ch.6)
│   │   ├─ Very long tasks (100+ steps) without losing state … MiMo-Code (Ch.7)
│   │   └─ Fully explainable, minimal dependencies …… pi (Ch.8)
│   │
│   ├─ In a desktop GUI → what do you value more?
│   │   ├─ Phone remote control + mixing in Claude Code … CodePilot (Ch.9)
│   │   └─ Protocol integration + replayable sessions ……… deepchat (Ch.10)
│   │
│   └─ Complex tasks that need workflow organization ……… Kun (Ch.11)
│
└─ Managing a team of agents / team collaboration ………… multica (Ch.12)
```

## 14.2 Scenarios

### Scenario 1: security-sensitive, unattended batch runs

**→ codex**. It is the only harness that makes "fully automatic + sandboxed offline" a first-class mode: in full-auto the agent is offline and confined to the working directory, so it can run unsupervised with confidence. The `suggest` → `auto-edit` → `full-auto` three-level mode lets you grant rights by task risk. Good for: CI fixes, large-scale refactors, overnight runs.

### Scenario 2: you want "the best interface in a terminal"

**→ grok-build**. Full-screen TUI + mouse + inline diffs get close to an IDE feel; subagents come with worktree isolation, good for developing several independent features in parallel. If you already have a pile of Claude Code skills / hooks / MCP configs, it is fully compatible with zero configuration — the cheapest migration.

### Scenario 3: you don't want to be locked to any vendor

**→ opencode**. 75+ providers and local models (Ollama / LM Studio / vLLM) have equal standing, and MCP config is compatible with the Claude Code schema; the client/server architecture lets TUI, desktop, and IDE share one server. Good for: team-wide tool standardization, frequent model switching, local offline scenarios.

### Scenario 4: domestic-model users / you need input that explains the problem clearly

**→ kimi-code**. Kimi subscription works out of the box; video input (drag in a screen recording and turn it into code) and AI-native MCP configuration (`/mcp-config`, configure tools conversationally) are its signature moves; a single binary that needs no Node is the friendliest distribution for constrained environments.

### Scenario 5: long-horizon big tasks (refactoring a monorepo, 100+ steps)

**→ MiMo-Code**. Four-layer memory + KV-cache checkpoint subagent + judge acceptance — purpose-built against "losing the plot mid-task" and "wrapping up too early." It is also built on the opencode ecosystem, so habits are similar and onboarding is smooth.

### Scenario 6: minimalists / you want to understand what an agent is actually doing / developers who want to reuse components

**→ pi**. Four tools, a system prompt under 1000 tokens, every action explainable; `pi-ai` / `pi-agent-core` are agent-building blocks you can reuse directly. Good for: learning how agents work, building your own agent, and users with zero tolerance for black boxes.

### Scenario 7: desktop workflow, but you're elsewhere

**→ CodePilot** (heavy on remote control and the dual engine) or **deepchat** (heavy on protocol integration and replayable sessions). Want phone/IM remote control? CodePilot. Want ACP agents like Claude Code working visibly inside a GUI, with sessions that replay like tape? deepchat.

### Scenario 8: complex tasks need "workflow organization"

**→ Kun**. The six-step flow Clarify → Design → Plan → Code → Review → Ship plus Agent Graph dependency-graph delegation — tasks can be paused, retried, and accepted node by node. Mind the license (PolyForm Noncommercial) restriction on commercial use.

### Scenario 9: you have a team of agents / a team to collaborate

**→ multica**. Dispatch tasks to multiple agent CLIs — Claude Code, Codex, and so on — with the full issue lifecycle, real-time progress, and SKILL.md experience capture. Good for: organizations where agents are already a productivity fact.

## 14.3 Combos

Selection doesn't have to be exclusive. It is the norm for the projects in this book to interoperate:

- **codex + multica**: multica drives codex's fully automatic batch runs; the platform handles dispatch and acceptance;
- **deepchat + any ACP agent**: terminal agents get a GUI cockpit;
- **pi-ai + your own stack**: build your own agent from pi's components, then borrow MiMo-Code's memory ideas.

## 14.4 Final Reminders

1. **License first**: CodePilot (BSL-1.1, converting to Apache in 2029), Kun (PolyForm Noncommercial), multica (commercial add-on terms) — check before commercial use;
2. **Ecosystem compatibility**: if you already own Claude Code assets (skills/hooks/MCP configs), grok-build and opencode are the cheapest compatibility paths;
3. **Long tasks ≠ short tasks**: MiMo-Code's memory system is a burden on short tasks; pi's minimalism is a weakness on long ones. Choose by task shape, not by name recognition.

<div class="chap-meta">
<b>Appendix</b> Glossary — a quick reference for the concepts used across the book
</div>
