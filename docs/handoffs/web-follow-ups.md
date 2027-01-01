---
spec: none
---

# web-follow-ups: handoff

Small open points from `first-outfit` and `outfit-backup`, both implemented. None has a spec. A change in behaviour needs one first (`write-spec`), or Sam's ask.

## Next session

Start line: `Build the next web follow-up from docs/handoffs/web-follow-ups.md`, in a new session from latest main.

Now: branch `feat/outfit-backup-6` built, not pushed, last `pnpm check` passed, next action: Sam approves AC-15 and AC-16 of `outfit-backup` and a third review round, then open its PR for the two follow-ups below. Delete each one here when it is done or dropped, and this file with the last.

Read: this file, `packages/web/AGENTS.md`.

Follow-ups:

- Undo tapped while a restore of the same outfit is still running can store it twice: the restore drops the Undo only when it ends. The copy can be deleted by hand. Turn the Undo off when a restore starts, and on again if it fails (#28).
- `refresh()` in `backup-page.ts` loads every photo, only to count the outfits and read their ids. Read the keys only (`getAllKeys()`).
