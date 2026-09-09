# ADR 0001: Agent Runs — collapse chat + traces into a timeline of collapsible runs

**Status:** Proposed (2026-09-08)
**Related:**
trellis ADR 0043 — Graph-native eval ontology (eval run as a first-class graph concept),
trellis ADR 0018 — Explicit entity ids + field sync tiers (durable/realtime/derived field tiers),
[WorkUnit schema](../../src/lib/trellis/workunit/ontology.ts) (durable task with intent/evidence/decisions/progress),
[ToolCallTrace](../../src/lib/webmcp/protocol.ts) (per-tab audit of tool calls),
[UIMessage](../../src/lib/ai/protocol.ts) (chat transcript parts)

**Impacted components:**
`src/lib/chat/sessions.svelte.ts`, `src/lib/webmcp/store.svelte.ts`, `src/lib/webmcp/protocol.ts`,
`src/lib/ai/protocol.ts`, `src/lib/pages/ChatPage.svelte`, `src/lib/pages/TracesPage.svelte`,
`src/lib/trellis/workunit/`, `src/lib/constants/menu.ts`

---

## Context

WebMCP currently exposes agent activity across three independent surfaces with
inconsistent scopes and lifetimes:

| Surface | Scope | Persistence | Nature |
| --- | --- | --- | --- |
| **Chat** | per-tab (`TabChatSession`) | archived on reset, resumable | conversation transcript |
| **Traces** | per-tab (`ToolCallTrace[]`, capped 200) | in-memory, cleared on tab switch | audit of tool calls |
| **Evals** | global (localStorage) | durable | evaluation harness |

These scopes diverge, which surfaces as a real product problem the moment a user
asks "what happens when I reset the chat?" The three data sources have no
grouping: a `UIMessage[]` transcript and a `ToolCallTrace[]` list are both flat,
keyed only by browser tab, with no `runId`/`turnId` linking a tool call to the
turn that issued it. There is no concept of a *run* — a self-contained unit of
agent work — anywhere in the model.

Separately, the extension now embeds a durable WorkUnit abstraction
(`webmcp:WorkUnit`, with `intent`, `evidence`, `decisions`, `progress`) that is
conceptually the container for exactly this kind of agent activity. A run *is*
the execution cycle of a WorkUnit.

## Decision

Introduce a **Run** as the atomic unit of agent activity in WebMCP, and collapse
the **Chat** and **Traces** surfaces into a single timeline of collapsible runs.
Keep **Evals** as a separate global harness (see Alternatives).

### 1. The Run model

A `Run` is one agent turn: user prompt → agent reasoning → tool calls → response.

```
Run {
  id: runId            // stable, survives reset
  workUnitId?: string  // optional back-ref to the durable WorkUnit
  status: 'pending' | 'streaming' | 'complete' | 'error' | 'aborted'
  summary?: string     // collapsed-header label (e.g. "Find Stockholm stay")
  startedAt: number
  endedAt?: number
  messages: UIMessage[]      // conversation parts for this run
  traces: ToolCallTrace[]    // tool calls issued in this run
  error?: string
}
```

### 2. Data-model change: `runId` on messages and traces

Both `UIMessage` (`src/lib/ai/protocol.ts`) and `ToolCallTrace`
(`src/lib/webmcp/protocol.ts`) gain an optional `runId: string`. Traces are no
longer a flat per-tab list; they group under the run that issued them. The chat
session model (`TabChatSession`) becomes an ordered list of runs rather than a
flat message array.

### 3. Reset semantics

`resetChatForActiveTab` becomes: **archive the current run, start a new run.**
The old run is a self-contained unit that retains its messages and traces as
evidence. This dissolves the "should reset also wipe traces?" question — traces
belong to a run, so archiving the run archives them together; nothing is
orphaned or silently destroyed.

### 4. UI: timeline of collapsible runs

The Chat tab renders a vertical timeline of runs, newest first. Each run is a
collapsible accordion:

```
▸ Run #3  "Find Stockholm stay"   [2 tool calls · 1.4s]   ← collapsed header
  ├─ conversation messages
  ├─ traces waterfall (per-run)
  └─ linked evidence / decisions (WorkUnit, when bound)
```

The Traces tab is folded into the run accordion as a per-run waterfall, instead
of a separate global per-tab list. The header shows a terse summary + tool-call
count + duration so collapsed runs are scannable.

### 5. Run ↔ WorkUnit binding

A run may be bound to a durable `webmcp:WorkUnit`. When bound, the run's traces
populate the WorkUnit's `evidence`, and the run is recoverable across sessions
via the WorkUnit's `resumeState`. A run without a bound WorkUnit is ephemeral
session state; resetting it simply archives it.

## Consequences

- **Chat reset is now unambiguous** — it archives a run and starts a new one.
- **Traces become run-scoped** — the 200-cap flat list gives way to bounded
  per-run traces, so the audit trail is never arbitrarily truncated across a
  conversation.
- **The data model gains a `runId`** on messages and traces (a migration of the
  chat transcript / trace persistence format).
- **Evals stay global** — a batch evaluation harness is not a conversational
  turn; folding it into the run timeline conflates two distinct run shapes.
- **WorkUnit integration becomes the path to durable memory** — runs that bind
  to a WorkUnit survive browser restart; unbounded runs are transient.

## Alternatives considered

- **A. Keep Chat / Traces / Evals separate (status quo).** Rejected: inconsistent
  scopes and lifetimes make "reset" and "where does this belong" genuinely
  ambiguous, which is the problem that motivated this ADR.
- **B. Fold Evals into the run timeline too.** Rejected: an eval run is a batch
  execution of many cases against a model, not a single conversational turn.
  Conflating them forces the accordion to hold two incompatible shapes.
- **C. Fold only Chat + Traces into runs, keep Evals global (chosen).** Evals
  remain a durable global harness; chat and traces become run-scoped.
- **D. Make a run = a whole conversation session (coarser than a turn).**
  Considered. A session is the reset boundary, but a session can contain many
  tool calls and turns; grouping at the session level loses the per-turn
  granularity that makes traces readable. Chosen granularity is the turn.

## Open questions

- **Run granularity: turn vs session.** This ADR chooses the turn. If users
  overwhelmingly think in sessions, we can re-derive a session as a contiguous
  group of runs without changing the run primitive.
- **Is a Run a first-class graph entity or a UI grouping?** The chosen shape is a
  UI/data grouping that may bind to a `WorkUnit`. Promoting `Run` to its own
  `SchemaDefinition` (mirroring trellis `AgentRun` / `DecisionTrace`) is a
  follow-up if runs need to be queried across sessions independently.
- **Eval runs as a separate view.** Whether eval results should surface as their
  own timeline (rather than the global Evals harness) is deferred.
