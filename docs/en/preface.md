# Preface

> Between 2024 and 2026, "coding agents in the terminal" went from a niche toy to an everyday tool. Claude Code led the way, and major vendors and the open-source community followed, producing a crop of **Agent Harnesses** — similar in features, different in implementation. They share a common skeleton, but each goes its own way on security policy, extension mechanics, and product form.

## Why This Book

By 2026, installing a coding agent takes a minute. The genuinely scarce information has shifted: it is no longer "what can it do", but "how does it do it".

On the surface, all ten projects are "robots that edit your code in the terminal"; underneath, they embody ten engineering philosophies:

- **codex** believes in constraints: sandboxes, approvals, offline mode — eliminating the possibility of "breaking things" at every level;
- **pi** believes in minimalism: four tools, a thousand-token prompt, every agent action laid bare for you to see;
- **MiMo-Code** believes in memory: checkpoint subagents and hierarchical memory push long-running tasks past 200 steps;
- **multica** doesn't build an agent at all — it builds the agent's "boss".

This book dissects these ten projects' features and implementations one by one, including language, architecture, agent loop, tool system, state storage, and model support. One question runs through the entire book: *the skeleton of agent harnesses has converged — so where do the differences actually lie?*

## Scope

The ten projects fall into three schools by form:

| School | Projects | Common ground |
|---|---|---|
| Terminal-native | codex, grok-build, opencode, kimi-code, MiMo-Code, pi | TUI/CLI as the first-class interface; everything happens in the terminal |
| Desktop & workbench | CodePilot, deepchat, Kun | Desktop GUI first; the agent as a composable capability |
| Orchestration platform | multica | Doesn't implement an agent itself; orchestrates multiple agent CLIs |

## Methodology & Data Sources

- Primary sources: each project's GitHub repository, README, and official announcements (x.ai, OpenAI Changelog, etc.);
- Research window: August 2026. All star counts are approximations from that time and only indicate order of magnitude;
- Anything we could not verify is simply not written into the book — it is marked "unverified" rather than guessed at.

## Corrections & Clarifications

Our research corrected several claims floating around the community; let's set the record straight:

1. **pi-mono is by badlogic (Mario Zechner)**, not Harrison Chase; the repository has been renamed to `earendil-works/pi`. Crediting it to the LangChain family is a misattribution.
2. **Kun has nothing to do with opencode**: Kun is a product of the independent organization KunAgent. The claim that it is "the core component behind opencode" has no source.
3. **deepchat's original repository is untraceable**: the commonly cited `GetMegaAI/deepchat` now 404s; the project is actually maintained at `ThinkInAIXYZ/deepchat`.
4. **MiMo-Code is a fork of opencode**: Xiaomi deeply reworked it on top of opencode (memory system, checkpoint subagents, etc.) while keeping its server/client structure. It is both an adaptation and a common reference for observing opencode's architecture.
5. **multica's main repository is `multica-ai/multica`** (Go implementation, ~44k stars). There are also several unrelated small projects with the same name on GitHub — don't search for the wrong one.

## How to Read This Book

- Readers unfamiliar with agent mechanics should start with Part 1 (the general overview), which builds the conceptual framework used throughout the book;
- Readers with a clear preference can jump straight to the matching chapters in Parts 2, 3, and 4 — each chapter stands on its own;
- Readers in a hurry to decide should flip to Part 5: the feature matrix in Chapter 13 and the selection guide in Chapter 14.

This book is a static document with no tracking scripts; all links in the text point to the projects' official repositories.

— The editor, August 2026
