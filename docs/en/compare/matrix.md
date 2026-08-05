# Ch.13 · Feature Matrix

> All ten projects in one table: language, UI, model support, MCP, permissions, checkpoints, parallelism, and distinguishing features. ● supported / ◐ partial or limited / ○ not supported.

## 13.1 Main Matrix

| Project | Language | Interaction | Model support | MCP | Permissions & approval | Checkpoint | Parallelism / multi-agent | Highlights |
|---|---|---|---|---|---|---|---|---|
| **codex** | Rust + TS | Terminal CLI | GPT family + compatible APIs | ● | ● three-level approval + sandbox | ● thread history | ● subagents v2 | strict sandbox + fully automatic offline mode |
| **grok-build** | Rust | Full-screen TUI | Grok + custom (OpenAI/Anthropic protocols) | ● | ● Plan Mode + approval | ● stateful sessions | ● subagents + worktree | zero-config Claude Code ecosystem compatibility |
| **opencode** | Go → TS | TUI + desktop app | 75+ providers | ● | ● allow/deny | ● SQLite resume/revert | ◐ build/plan dual agents | client/server, multiple clients |
| **kimi-code** | TypeScript | TUI | Kimi + OpenAI-compatible | ● | ◐ hooks gating | ◐ session persistence/migration | ◐ coder/explore/plan subagents | video input + AI-native MCP configuration |
| **MiMo-Code** | TypeScript | TUI | MiMo + 75+ compatible | ● | ● opencode lineage | ● four-layer memory + KV-cache checkpoint | ● on-demand subagents | stable on 200+ step long tasks |
| **pi** | TypeScript | TUI | 40+ providers (pi-ai) | ○ | ○ none (optional container isolation) | ● session tree fork/compact | ○ none (deliberate) | 4-tool minimalism + <1000 tokens |
| **CodePilot** | TypeScript | Desktop GUI | 17+ providers | ● | ◐ on demand (Claude Code engine) | ● checkpoint rollback | ○ | IM remote control + dual engine |
| **deepchat** | TypeScript | Desktop GUI | dozens of providers | ● | ○ | ● tape session resume | ○ | ACP coding agent integration |
| **Kun** | TypeScript | GUI + TUI | multi-vendor + self-hosted | ● | ● sandbox + approval | ● compaction/fork/resume | ◐ Agent Graph delegation | six-step workflow + dependency graph |
| **multica** | Go + TS | Web platform | none (drives 13+ agent CLIs) | ○ | ○ delegated to underlying agents | ◐ issue state machine | ● Squads multi-agent | agent orchestration layer (Jira-like) |

## 13.2 Observations by Dimension

### Language Distribution

The terminal-native school shows a clear "system-language preference": codex (Rust) and grok-build (Rust) bet on performance and a single binary; opencode (Go → TS) and kimi-code, MiMo-Code, and pi (TypeScript) bet on ecosystem and iteration speed. The desktop school is uniformly TypeScript (Electron). The lone outlier is multica — Go backend + Next.js frontend, because its center of gravity is a web platform, not a terminal.

### Interaction Modes

- **Pure terminal**: codex, pi
- **TUI (full-screen / enhanced)**: grok-build, kimi-code, MiMo-Code, opencode (TUI + desktop)
- **Desktop GUI**: CodePilot, deepchat
- **GUI + TUI**: Kun (shared runtime)
- **Web platform**: multica

### MCP Support

Eight projects support MCP natively; the two exceptions each have their reasons: pi deliberately ships without it (minimalist philosophy — it uses its own extensions), and multica doesn't do it (it manages "agents that carry MCP").

### The Permission-Philosophy Spectrum

```
default trust ────────────────────────────────→ default suspicion
pi        deepchat  CodePilot  Kun    kimi-code  opencode  grok-build  codex
(no approval)(delegated)(on demand)(approval) (hooks)   (allow/deny)(Plan+approval)(sandbox+3-level)
```

### Checkpoint & Memory

- **Most systematic**: MiMo-Code (four-layer memory + checkpoint subagent + KV-cache inheritance)
- **Lightest**: pi (JSONL session tree — fork is a checkpoint)
- **Most structured**: opencode (SQLite, resume/retry/revert)
- **Most replayable**: deepchat (tape-style session recording)

### Parallelism Models

- **In-process parallel subagents**: codex, grok-build (+worktree), MiMo-Code
- **In-task delegation**: Kun (Agent Graph dependency graph)
- **Cross-process orchestration**: multica (Squads over multiple independent agent CLIs)
- **Deliberately none**: pi

## 13.3 One-Liners

| Need | Project |
|---|---|
| Security-first, unattended | codex |
| The best interface in a terminal | grok-build |
| Vendor-neutral, multi-client | opencode |
| Domestic models + video input | kimi-code |
| Very long tasks without losing state | MiMo-Code |
| Minimal and explainable | pi |
| Desktop + phone remote control | CodePilot |
| Desktop + protocol integration | deepchat |
| Task-level workflows | Kun |
| Managing a team of agents | multica |

<div class="chap-meta">
<b>Next</b> Ch.14 · Selection Guide — walking the decision path scenario by scenario
</div>
