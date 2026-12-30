# Template sync

Which pull requests merged into the template are in this repo (spec: `docs/specs/template-sync.md`). `pnpm template:sync` lists the ones with no row, and a daily workflow opens a `template-sync` issue for each.

Copied at template commit `c8cae8a`. Everything merged before the `Since:` date is in the copy.

Upstream: sam-bush-projects/ai-bootstrap
Since: 2026-12-27

| Template PR | Status  | Port | Notes                                                                                                                                                                                                                                                                                                |
| ----------- | ------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #130        | ported  |      | In the template when this repo was copied.                                                                                                                                                                                                                                                           |
| #131        | skipped |      | Template-only: the plan for a pilot that measures the template itself, on job-alerts code.                                                                                                                                                                                                           |
| #132        | skipped |      | Template-only: builds the pilot from #131; its spec says it is not ported.                                                                                                                                                                                                                           |
| #133        | ported  | #7   | Fixes slice 2 of `review-verdicts`.                                                                                                                                                                                                                                                                  |
| #134        | skipped |      | Template-only: more of the pilot from #131; its spec says it is not ported.                                                                                                                                                                                                                          |
| #135        | ported  | #9   | Fixes slice 2 of `review-verdicts`.                                                                                                                                                                                                                                                                  |
| #136        | skipped |      | Template-only: more of the pilot from #131; its spec says it is not ported.                                                                                                                                                                                                                          |
| #138        | adapted | #17  | The lessons in the skills, rules and docs. `docs/setup.md`: `--no-use`, or the Node command fails in this repo. Not taken: the template's own retro, its handoff edit, `README.md` path A, the bootstrap prompt, and the `retro-collect-week` spec, which comes with the template PR that builds it. |
| #140        | pending |      | Only its spec, `retro-collect-week`, is here: the criteria are the template's, and AC-5 is run there. The port of slice 1 is next.                                                                                                                                                                   |
