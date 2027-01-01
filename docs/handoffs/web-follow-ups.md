---
spec: none
---

# web-follow-ups: handoff

Small open points from `first-outfit` and `outfit-backup`, both implemented. None has a spec. A change in behaviour needs one first (`write-spec`), or Sam's ask.

## Next session

Start line: `Build the next web follow-up from docs/handoffs/web-follow-ups.md`, in a new session from latest main.

Now: branch `feat/first-outfit-6` in review, uncommitted none, last `pnpm check` passed, next action: build the three follow-ups below, which Sam asked for on 2027-01-01 ("Yes all"): the first two as `outfit-backup` slice 6, then the golden slice. Delete each one here when it is done or dropped, and this file with the last.

Read: this file, `packages/web/AGENTS.md`.

Follow-ups:

- Undo tapped while a restore of the same outfit is still running can store it twice: the restore drops the Undo only when it ends. The copy can be deleted by hand. Turn the Undo off when a restore starts, and on again if it fails (#28).
- `refresh()` in `backup-page.ts` loads every photo, only to count the outfits and read their ids. Read the keys only (`getAllKeys()`).
- Replace the golden slice example (`AGENTS.md`, Golden slice) with this app's own first slice, in its own PR.
