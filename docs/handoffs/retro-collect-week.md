---
spec: docs/specs/retro-collect-week.md
---

# retro-collect-week: handoff

## Plan

Reviewed 2026-12-30 by the main session. This spec is ported from the template, `sam-bush-projects/ai-bootstrap`, slice by slice. Each slice is one template PR and one port PR (`port-template` skill). Don't build slice 2 here from the spec: port it.

**Slice 1** (AC-1 to AC-3): port template PR 140. The script, tests, fixtures, workflow and skill it changes are the same here as in the template before it, so its changes apply as they are. `AGENTS.md`, `docs/retros/README.md` and `packages/harness/AGENTS.md` differ here: make the same edits by hand, and check that `AGENTS.md` stays under its cap. `pnpm slice:size` allows one spec per PR and slice 1 edits `docs/specs/learning-loop.md`, so this spec merges first, in its own PR.

**Slice 2** (AC-4): port the template PR that builds it, once it is merged. AC-5 is run in the template, not here, so it needs no row in `docs/setup.md`.

## Slices

| #   | State       | Branch | PR  |
| --- | ----------- | ------ | --- |
| 1   | not started |        |     |
| 2   | not started |        |     |

## Next session

Start line: `Build slice 1 of docs/specs/retro-collect-week.md`, in a new session from latest main.

Now: branch claude/project-thread-ygl89i, uncommitted none, last `pnpm check` passed, next action port slice 1 (template PR 140) once this file is on main. It should merge before Monday 2027-01-04, when the weekly retro runs. Then slice 2, once the template has merged it: its port sets the spec to `implemented` there and in the index, and deletes this file, if the template has recorded AC-5 by then.

Read: the spec, this file, `docs/template-sync.md`.

Lessons: `AGENTS.md` is 7 bytes under its cap.
