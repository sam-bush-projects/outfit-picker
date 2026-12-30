---
spec: docs/specs/retro-collect-week.md
---

# retro-collect-week: handoff

## Plan

Reviewed 2026-12-30 by the main session. This spec is ported from the template, `sam-bush-projects/ai-bootstrap`, slice by slice. Each slice is one template PR and one port PR (`port-template` skill). Don't build slice 2 here from the spec: port it.

**Slice 1** (AC-1 to AC-3): the port of template PR 140. The script, tests, fixtures, workflow and skill are the template's, unchanged. The spec merged before it, in #19.

**Slice 2** (AC-4): the port of template PR 141. The script, tests and fixtures are the template's, unchanged. AC-5 is run in the template, not here, so it needs no row in `docs/setup.md`.

## Slices

| #   | State     | Branch                       | PR  |
| --- | --------- | ---------------------------- | --- |
| 1   | merged    | claude/project-thread-ygl89i | #20 |
| 2   | in review | claude/project-thread-nubrtw |     |

## Next session

Start line: `Close docs/specs/retro-collect-week.md once the template has recorded AC-5`, in a new session from latest main.

Now: branch claude/project-thread-nubrtw, uncommitted none, last `pnpm check` passed, next action once slice 2's PR is merged and the template's spec shows the AC-5 result: name that result in the spec, set the spec to `implemented` there and in the index, then delete this file. The port of the template PR that records AC-5 can do this.

Read: the spec, this file, `docs/template-sync.md`.

Lessons: `AGENTS.md` is 2 bytes under its cap: trim before adding.
