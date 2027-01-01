---
spec: none
---

# web-follow-ups: handoff

Small open points from `first-outfit` and `outfit-backup`, both implemented. None has a spec. A change in behaviour needs one first (`write-spec`), or Sam's ask.

## Next session

Start line: `Pick the next web follow-up from docs/handoffs/web-follow-ups.md with Sam`, in a new session from latest main.

Now: branch none, uncommitted none, last `pnpm check` passed, next action: ask Sam which of the seven follow-ups below to do, if any. Delete each one here when it is done or dropped, and this file with the last.

Read: this file, `packages/web/AGENTS.md`.

Follow-ups:

- Undo tapped while a restore of the same outfit is still running can store it twice: the restore drops the Undo only when it ends. The copy can be deleted by hand. Turn the Undo off when a restore starts, and on again if it fails (#28).
- `refresh()` in `backup-page.ts` loads every photo, only to count the outfits and read their ids. Read the keys only (`getAllKeys()`).
- After saving a photo from the "Nothing saved" message, that message stays until a warmth is tapped again (#5).
- If "Wear it" fails after another button was tapped, the page doesn't say so (#5).
- "No Cold outfit is free today" also shows when no Cold outfit was ever saved (#5).
- Storage protection is asked for once, so a refusal before the app is installed is final. Consider asking again after installing (#10).
- Replace the golden slice example (`AGENTS.md`, Golden slice) with this app's own first slice, in its own PR.
