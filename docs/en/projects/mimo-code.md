# Chapter 7 · MiMo-Code (Xiaomi MiMo)

> Xiaomi's open-source, terminal-native coding agent harness, whose motto is "Where Models and Agents Co-Evolve." At its core it is a deep fork of opencode, but the rework runs deep enough to stand on its own: four-layer persistent memory, a dedicated checkpoint subagent, and KV-cache inheritance — purpose-built to treat the "amnesia" and "crashes" of long-horizon tasks (200+ steps).

<div class="chap-meta">
<b>Repo</b> github.com/XiaomiMiMo/MiMo-Code · <b>Author</b> Xiaomi MiMo team · <b>Language</b> TypeScript · <b>License</b> MIT · <b>Stars</b> ≈ 12.6k (2026-08) · <b>Lineage</b> fork of opencode · <b>Source analysis baseline</b> commit bf2d300
</div>

## 7.1 Overview

MiMo-Code is built on opencode (package names changed to `@mimo-ai/*`) and bets everything on the common disease of every agent: long-horizon stability. After 100 or 200 steps, ordinary agents forget their original intent, blow up their context, or crash mid-task and lose progress. MiMo-Code answers this head-on with a memory-plus-checkpoint system, and outlets like VentureBeat have covered its strong showing on very long tasks (200+ steps). It is also the archetype of "a model vendor building a harness": Xiaomi's MiMo model family and this harness iterate together, each pushing the other forward.

## 7.2 Core Features

- **Four-layer persistent memory**:

| Layer | File | Responsibility |
|---|---|---|
| Long-term intent | `MEMORY.md` | User goals and project conventions. The "original intent" that stays constant across sessions |
| Checkpoint | `checkpoint.md` | How far the task has progressed, what to do next |
| Working notes | `notes.md` | Reusable facts discovered during research |
| Progress log | `tasks/` | Per-task work log (SQLite FTS5 full-text search) |

- **A dedicated checkpoint-writer subagent**: it inherits the parent agent's KV cache, driving the cost of "writing a checkpoint" down to nearly zero (no need to re-read the context), so checkpoints can be flushed to disk frequently and cheaply.
- **Automatic triggers**: a checkpoint fires automatically when the context reaches 20% / 45% / 70% usage; after a crash, task state can be rebuilt from the checkpoint. "Crashed halfway through a task" no longer means losing all progress.
- **build / plan / compose modes**: switchable via Tab; the mode locks in after the first message, preventing "mode drift" mid-task.
- **On-demand parallel subagents**: spawn subagents on demand to work in parallel.
- **`/goal` + an independent judge model**: once you set completion conditions, an independent judge model verifies "is it actually done?", stopping the agent from wrapping up early out of optimism — the number one failure mode of long-horizon tasks.
- **JS workflow scripts**: multi-step workflows like `deep-research` are written as reusable JS scripts; 20+ built-in skills.
- **Self-evolution**: `/dream` and `/distill` let the agent summarize its own experience and distill it into reusable skills/memory; `/voice` enables voice input.

## 7.3 Source-Level Anatomy

### Repo layout (vs. opencode: a big merge)

Compared with opencode's monorepo (30 packages), MiMo-Code flattens everything into 19 packages: `core / server / protocol / llm / cli / client / codemode / effect-*` are all deleted and folded into the single `packages/opencode` package (named `@mimo-ai/cli`, with `"exports": {"./*": "./src/*.ts"}`). It also adds source directories opencode simply does not have: `memory/`, `actor/`, `task/`, `workflow/`, `cron/`, `team/`, `inbox/`, `history/`, `metrics/`, `file/`.

### Entry point & agent loop

The entry point is `packages/opencode/bin/mimo`. The loop shares its lineage with opencode (`session/prompt.ts:2482 prompt()` → `loop()` :4231 → `runLoop` :3131); the key difference is that **message slices are isolated by agentID**:

```ts
// prompt.ts:3131-3135
while (true) {
  if (!agentID || agentID === "main") yield* status.set(sessionID, { type: "busy" })
  yield* inbox.drain(sessionID, agentID ?? "main").pipe(Effect.ignore)

  // F37: filter by agentID so subagent slices stay isolated ...
  let msgs = yield* MessageV2.filterCompactedEffect(sessionID, {
    contextFrom: session.contextFrom, contextWatermark: session.contextWatermark,
    agentID: agentID ?? "main",
  })
```

The main agent and multiple actors run concurrently under **the same sessionID** (each seeing its own message slice). Compared with opencode's separate parent/child session slicing, this is a "subagents as shards of one session" design.

### Tool system & write sandbox

Tool definitions work the same way as in opencode (Effect Schema), but with more built-in tools: `tool/registry.ts:240-267` (bash / read / edit / write / actor / memory / history / task / cron / session / workflow / toolscript …). New additions include the actor tool (`tool/actor.ts`, spawn / run / wait / cancel for subagents), a session tool (peers messaging each other), and a workflow tool (`tool/workflow.ts`, inline JS orchestration).

On the security side there is a gate opencode lacks: every write tool funnels through `tool/external-directory.ts:89 assertWriteAllowed`, which calls `assertAgentWriteSandbox` from `tool/memory-path-guard.ts` — **the checkpoint-writer may only write to the memory tree**, nowhere else.

### The checkpoint-writer subagent and KV-cache inheritance (the flagship mechanism of this book)

The agent is defined in `agent/agent.ts:343-385` with no prompt field, because the fork contract freezes the parent context. The trigger point is `session/checkpoint.ts:586 tryStartCheckpointWriter`: at fork time, `buildPrefix` (`session/llm-request-prefix.ts:47`) freezes the **parent agent's system prompt + tools + all messages up to the watermark** into a `ForkContext` (`actor/spawn.ts:70-112`); the subagent's runLoop takes the fork branch (`prompt.ts:3613-3654`):

```ts
// prompt.ts:3653-3655
const modelMsgs: ModelMessage[] = [...forkCtx.inheritedMessages, ...ownNewModelMsgs]
// additions is empty for fork agents: system is taken verbatim from forkCtx.system.
```

The whole chain as a diagram — note that the key to "inheriting the KV cache" is the middle step:

```mermaid
flowchart TD
    A["Main agent runLoop<br/>context at 20% / 45% / 70%"] --> B["tryStartCheckpointWriter<br/>session/checkpoint.ts:586"]
    B --> C["buildPrefix<br/>llm-request-prefix.ts:47<br/>freezes parent system + tools + messages up to watermark"]
    C --> D["ForkContext<br/>actor/spawn.ts:70-112"]
    D --> E["checkpoint-writer subagent starts<br/>agent/agent.ts:343-385<br/>(no prompt field; contract frozen)"]
    E --> F["subagent first request = parent request prefix byte-for-byte<br/>prompt.ts:3653-3655"]
    F --> G["hits provider KV / prompt cache<br/>checkpoint write cost ≈ 0"]
    G --> H["Write tool flushes to disk<br/>memory-path-guard restricts writes to memory tree"]
    H --> I["checkpoint.md / MEMORY.md / notes.md / tasks/"]
```

The subagent's first LLM request is byte-identical to the parent's request prefix, so it hits the provider's KV/prompt cache directly (the source comment reads: "Schema parity with parent … prompt-cache parity") — that is what "inheriting the KV cache" actually means: not sharing some cache handle, but **making the request prefixes byte-identical** and collecting the cache windfall. Tool visibility is likewise aligned via `forkCtx.parentPermission` (prompt.ts:3700). The writes are done by the writer with the Write tool, restricted by memory-path-guard to the memory tree only (`checkpoint.ts:120-137` seeds the templates first).

### /goal and the judge model

`session/goal.ts`: `JUDGE_SYSTEM` (:64), `evaluate` (:144 — a separate model call, temperature 0, structured `Verdict` output). Before runLoop stops, it passes through `goalGate` (`prompt.ts:2763-2830`):

```mermaid
flowchart TD
    A["runLoop about to stop"] --> B{"Is /goal set?"}
    B -->|"no"| C["end directly"]
    B -->|"yes"| D["goalGate<br/>prompt.ts:2763-2830"]
    D --> E["judge model reads the full transcript<br/>session/goal.ts evaluate :144"]
    E --> F{"conditions met?"}
    F -->|"met"| C
    F -->|"not met"| G{"retried 12 times?<br/>MAX_GOAL_REACT"}
    G -->|"no"| H["re-inject goal info, keep running"]
    H --> D
    G -->|"yes"| C
    C --> I["fail-open: stopping is allowed even if the judge errors"]
```

The judge reads the full transcript to decide whether the conditions are met; if not, the goal info is re-injected and the run continues, capped at `MAX_GOAL_REACT=12` (prompt.ts:165); if the judge itself fails, it is fail-open — stopping is allowed (the user is never blocked).

### Where the four-layer memory lands

`session/checkpoint-paths.ts` defines the paths: `checkpoint.md` (`<data>/memory/sessions/<sid>/`), `MEMORY.md` (`<data>/memory/projects/<pid>/`), `notes.md`, `tasks/<tid>/progress.md`; the templates live in `session/checkpoint-templates.ts` (the checkpoint is split into sections §1–§11, each with a token budget). The resume path is `session/prompt.ts:367 rebuildFromCheckpoint`: it reads checkpoint.md back into the context and continues.

### Permissions: hardPermission in plan mode

The build / plan / compose agents live in `agent/agent.ts:131-221`. The change relative to opencode: the plan agent gains a `hardPermission` field (agent.ts:193-205, `edit: {"*": "deny", plans/*.md: "allow"}`), whose comment states plainly that "user/session config may not relax it; it is re-appended at runtime and always takes effect last" — opencode only uses `Permission.merge`, which user rules can override.

### End-to-end code path

1. Input → `bin/mimo` → `cli/cmd/tui.ts` (or `run.ts`)
2. The server receives it → `server/server.ts:94 listen` → Hono route `routes/instance/session.ts:1089` `SessionPrompt.Service.use(svc.prompt)`
3. Loop → `session/prompt.ts:2482 prompt()` → `loop` (:4231) → `runLoop` (:3131)
4. LLM + tools → `resolveTools` (:1080, includes the actor tool allowlist) → `handle.process`; the fork branch (:3613) replays `inheritedMessages`
5. Tool execution → dispatched by `tool/registry.ts`; write tools go through `assertWriteAllowed` (`tool/external-directory.ts:89`) → `memory-path-guard.ts`
6. Results flow back → `session/processor.ts` settle → bus → SSE (`routes/global.ts`) → client
7. Output → TUI rendering (with the goal verdict marker, `cli/cmd/tui/feature-plugins/sidebar/goal.tsx`)

### Key files

| Path | Responsibility |
|---|---|
| `packages/opencode/src/session/prompt.ts` | Main loop + fork branch + goalGate (4,828 lines) |
| `packages/opencode/src/session/checkpoint.ts` | checkpoint-writer trigger / progress / settle |
| `packages/opencode/src/session/checkpoint-paths.ts` | Paths for the four-layer memory files |
| `packages/opencode/src/session/checkpoint-templates.ts` | checkpoint / memory / notes templates and per-section budgets |
| `packages/opencode/src/session/goal.ts` | The `/goal` judge model implementation |
| `packages/opencode/src/actor/spawn.ts` | ForkContext freezing and the actor lifecycle |
| `packages/opencode/src/session/llm-request-prefix.ts` | Capturing the parent request prefix (KV cache alignment) |
| `packages/opencode/src/tool/memory-path-guard.ts` | Write sandbox for the checkpoint-writer |
| `packages/opencode/src/agent/agent.ts` | build / plan / compose / checkpoint-writer definitions and hardPermission |
| `packages/opencode/src/tool/task.ts` + `task/task.sql.ts` | Task tree SQLite + progress log |

## 7.4 What It Is NOT For

- **Users with short, quick tasks**: on a 5-minute task, the memory and checkpoint machinery is a sledgehammer for a nut — several extra layers of files and mechanisms for nothing.
- **Users wary of fork lineage**: it inherits opencode's architecture along with opencode's migration leftovers (the old engine packages still coexist); you must keep up with upstream changes yourself.
- **Users who prefer minimalism and transparency**: with four-layer memory + subagents + a judge model, internal state is an order of magnitude more complex than pi (Chapter 8), and the surface to debug when something goes wrong is much larger.
- **Users who neither use MiMo models nor bring their own keys**: it is compatible with 75+ providers, but the unique value of "models and agents co-evolving" mainly pays off on MiMo models.

## 7.5 Quick Start

```bash
# 安装：README 提供脚本（继承 opencode 的单二进制分发方式）
mimo                                          # 交互式 TUI
mimo /goal 目标描述                           # 设定目标 + 独立验收
mimo /distill                                 # 沉淀经验为 skill
mimo /voice                                   # 语音输入
```

## 7.6 Takeaways

Of everything in this book, MiMo-Code takes the "memory system" the most seriously. Two mechanisms are worth borrowing for any long-horizon agent: making the checkpoint a dedicated subagent that shares the KV cache (in practice: freezing the parent's request prefix at fork time so the subagent's first request is byte-identical to the parent's and hits the prompt cache); and the four-layer division of labor — long-term intent, checkpoint, notes, and log each doing its own job instead of one `CONTEXT.md` catch-all. The plan mode's hardPermission (which even user config cannot relax) is also a step beyond opencode on the security front. Starting life as a fork is nothing to be ashamed of; solving a real problem nobody else solved is the actual skill.

<div class="chap-meta">
<b>Next chapter</b>Chapter 8 · pi — the minimalism of four built-in tools: a system prompt under 1000 tokens
</div>
