---
spec: docs/specs/retro-collect-week.md
---

# retro-collect-week: handoff

## Plan

Reviewed 2026-12-30 by the main session. This spec is ported from the template, `sam-bush-projects/ai-bootstrap`, slice by slice. Each slice is one template PR and one port PR (`port-template` skill). Don't build slice 2 here from the spec: port it.

**Slice 1** (AC-1 to AC-3): the port of template PR 140. The script, tests, fixtures, workflow and skill are the template's, unchanged. The spec merged before it, in #19.

**Slice 2** (AC-4): port the template PR that builds it, once it is merged. AC-5 is run in the template, not here, so it needs no row in `docs/setup.md`.

## Slices

| #   | State       | Branch                       | PR  |
| --- | ----------- | ---------------------------- | --- |
| 1   | in review   | claude/project-thread-ygl89i |     |
| 2   | not started |                              |     |

## Next session

Start line: `Build slice 2 of docs/specs/retro-collect-week.md`, in a new session from latest main.

Now: branch claude/project-thread-ygl89i, uncommitted none, last `pnpm check` passed, next action port the template PR that builds slice 2, once it is merged there (mark slice 1 merged first). Slice 2 is the last: its port sets the spec to `implemented` there and in the index, and deletes this file, if the template has recorded AC-5 by then.

Read: the spec, this file, `docs/template-sync.md`.

Lessons: `AGENTS.md` is 2 bytes under its cap: trim before adding.
