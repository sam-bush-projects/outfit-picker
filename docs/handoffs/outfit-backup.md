---
spec: docs/specs/outfit-backup.md
---

# outfit-backup: handoff

## Plan

Reviewed 2026-12-29 by the main session. `web/` means `packages/web/`.

### AC → test map

Every test sits inside `describe("outfit-backup")`, in the file its criterion names. All are unit tests: happy-dom pages over `openStore(new IDBFactory())`, as in the existing tests. Use `it.each` for AC-3. AC-4 and AC-14 are live procedures.

### Invariants

| Invariant                                                                          | Module              | Slices  |
| ---------------------------------------------------------------------------------- | ------------------- | ------- |
| File format, checks and the three refusal messages; which outfits are already here | `web/src/backup.ts` | 1       |
| Reminder: 5 or more outfits whose ids aren't in a backup                           | `web/src/backup.ts` | 3       |
| All-or-nothing writes; tags, worn day and deletion change only through the store   | `web/src/store.ts`  | 1, 4, 5 |
| Tag lists, `localDay()`, showing a day, newest first                               | `web/src/pick.ts`   | 1, 4    |

Pages call these and hold no copy of the rules.

### Contracts (fixed, so later slices don't edit earlier tests)

```ts
// backup.ts
type Saved = Omit<Outfit, "id">;
encodeBackup(outfits: Outfit[]): Blob; // never writes ids
decodeBackup(file: Blob): Promise<Saved[]>; // throws BackupError; its message is the sentence shown
// store.ts additions
addAll(outfits: Saved[]): Promise<number[]>; // slice 1: one transaction; the new ids
get(id): Promise<Outfit | undefined>; // slice 4
setTags(id, { occasion?, warmth? }): Promise<void>; // slice 4
remove(id): Promise<Outfit>; // slice 5: the record as it was when deleted
// pages
mountBackup(root, { store, today, saveScreen, memory, changed }): { refresh(): Promise<void> };
mountOutfits(root, { store, changed? }): { reset(): void }; // slice 4
mountSuggest(...): { clear(): void }; // slice 2
```

- `saveScreen?: (name: string) => Promise<Pick<FileSystemFileHandle, "createWritable">>`. `main.ts` declares `showSaveFilePicker`, which TypeScript's DOM types lack.
- `memory: () => Pick<Storage, "getItem" | "setItem">`, as in `web/src/protect.ts`.
- Header: `{"format":"outfit-picker","version":1,"outfits":[{"occasion","warmth","worn","type","size"}]}`, with `format` always first.
- Remembered under one key, `last-backup`: `{ day: string | null, ids: number[] }`. Write the ids from slice 1, or slice 3 would nag about outfits that are already backed up.

Checks in `decodeBackup`, in this order:

1. Read only the first bytes. If they aren't `{"format":"outfit-picker"`: "This isn't an Outfit Picker backup". Covers a photo and an empty file, and never loads a large video.
2. No newline, or the line doesn't parse: "This backup is damaged".
3. A version above 1: "This backup needs a newer version of the app".
4. An unknown tag, a bad day, a type that isn't `image/…`, a bad size, or sizes that don't add up: "This backup is damaged".

### Slice 1: save every outfit to a file and restore it

1. `backup.test.ts` (AC-1, AC-3): mount the page and restore through its file input. Build at least one version 1 file by hand, so the format can't drift unnoticed. Add the "already here" half of AC-5 (settled below).
2. `backup-page.test.ts` (AC-2): a fake save screen whose `close()` resolves when the test says so.
3. `store.ts`: `addAll()`. Abort the transaction if any `add` throws, or the earlier ones still commit.
4. `backup.ts`: format, checks, `BackupError`, and the already-here rule. Compare photos in the file with those on the phone only, never with each other, or AC-1's pair collapses. Length first, then bytes.
5. `pick.ts`: `showDay("2026-12-29")` gives "29 December 2026".
6. `backup-page.ts`:
   - Both buttons, the last backup day, the "not encrypted" line and a status line.
   - Open the save screen first, directly in the tap, then list and write. Otherwise the browser may refuse to open it.
   - An `AbortError` from the save screen is a dismissal. The same error while writing is a failure: "Couldn't save the backup".
   - Disable both buttons while busy.
   - No `accept` on the restore input: the phone may grey out `.backup` files.
7. `index.html`: a third section, "Your outfits". `style.css`: the restore label looks like a button.
8. `main.ts`: mount it, `refresh()` after each save, hide the section when the store can't open.
9. `protect.ts`: also ask for protection after `addAll()`, with a case in `install.test.ts`.
10. Docs: `web/AGENTS.md`, root `AGENTS.md` Status.

### Slice 2: restoring next to existing outfits, and clear failures

- `backup.test.ts`: AC-5's messages, and AC-6 with the `_abort("QuotaExceededError")` method from `store.test.ts` on the second `add`. `backup-page.test.ts`: AC-7.
- Move the "out of space" test in `save-page.ts` into one shared function.
- `backup-page.ts`: the counts, the space message, the download through a link. "Added 1 outfit. 1 was already here."; the second time, "Added 0 outfits. 2 were already here."
- `suggest-page.ts` returns `clear()`, which counts as a tap, so a late answer can't come back. `main.ts` calls it after a restore.
- With none already here, the second sentence is left out: "Added 3 outfits."
- `clear()` empties the answer and unmarks the warmth; the occasion stays marked. `mountBackup` calls `changed` after every restore that succeeds, also one that added nothing. Test `clear()` in `suggest-page.test.ts`, with a late answer.
- After a download the page says "Backed up 2 outfits to Downloads. Copy the file off this phone." The day and ids are remembered as after the save screen.
- If the outfits can't be read when the page opens, the status line says "Couldn't open your outfits". `refresh()` never rejects, and never replaces the message of a restore or backup that just ended.
- `addAll()` in `store.test.ts`: an `add` that throws at once also keeps nothing, and the promise rejects.

### Slice 3: the reminder

- `backup-page.test.ts`: AC-8, AC-9. Remount with the same memory for "opened again"; a `memory` that throws for "can't be used".
- Count by id, not by "highest id backed up", which would hide unsaved outfits after a restore.
- After a restore, add the new ids to the remembered ones and leave the day alone. Keep a copy in memory, so the reminder also goes when storage is blocked.

### Slice 4: seeing outfits and fixing a tag

- `outfits-page.test.ts`: AC-10, AC-11, with the suggest page mounted beside it.
- `store.ts`: `get()` and `setTags()`, which reads and writes in one transaction, so it can't overwrite a new worn day.
- `dom.ts`: `choices()` can mark a value without triggering its action; `photoView()` can release its image address.
- `outfits-page.ts`: a tapped photo replaces the list, with "Back", and hides the browsing row, so there is only one "Work" button. Read the outfit again when it opens. After quick taps the last one wins; a failure goes back to the last saved tag.
- `main.ts`: `changed` clears the suggestion; a restore calls `reset()`.
- Settled before building:
  - `mountBackup` owns the section's heading, so `main.ts` mounts `mountOutfits` in a `div` it appends to that section, below the backup status line.
  - Closed, it shows only "See my outfits". A tap replaces that button with the row of four occasions. `reset()` goes back to closed, drops late reads and releases the photos.
  - Each small photo is a `button` with an `img` in it. Newest first means the highest id first: `newest(outfits, occasion)` in `pick.ts`. With none: "Nothing saved for Exercise yet".
  - The large view: "Back", the photo, "Last worn 1 December 2026" or "Not worn yet", then both rows with the outfit's tags marked. "Back" reads the list again for the same occasion, so an outfit moved to another occasion is gone from it.
  - A tap on the tag that is already marked writes nothing. Compare with the marked tag, not the last saved one: Mild then Cold, tapped quickly, must end as Cold.
  - Occasion and warmth are written apart, so a failure of one leaves the other. `changed` is called after each write that worked, also after "Back". The next tap clears "Couldn't save". A failure after "Back" still shows.
  - A list or an outfit that can't be read, or is no longer there: "Couldn't open your outfits".
  - `setWorn()` and `setTags()` share one read-and-write helper that fails on a missing outfit. This was planned for slice 5.

### Slice 5: deleting, with Undo

- `outfits-page.test.ts`: AC-12, AC-13. Prove "next backup" by decoding one made after the delete.
- `remove()` returns the record from the same transaction. Undo calls `addAll([outfit])` with the original id, which keeps its place and its backed-up state.
- A restore removes a waiting Undo, or the outfit could be stored twice.
- Settled before building:
  - `remove()` reads and deletes in one transaction, and rejects on a missing outfit, as `setTags()` does.
  - "Delete" is the last button of the large view, and is disabled while it works. When it worked, the list of the same occasion shows, read again, with "Deleted" and "Undo" above it. If another outfit was opened meanwhile, that one stays.
  - "Deleted" and "Undo" have their own row, not the status line, so the next tap doesn't take the Undo away. It stays until it is used, another outfit is deleted, or `reset()`.
  - Undo is disabled while it works, so a double tap can't store the outfit twice. When it worked, the row goes, and an open list is read again; an open large view stays.
  - Failures: "Couldn't delete", with the outfit still open and "Delete" enabled again; "Couldn't undo", with the Undo kept for another try.
  - `changed` is called after a delete and after an Undo that worked, never after a failure. `main.ts` then also calls the backup area's `refresh()`: the reminder and the backup button depend on the number of outfits.

### Settled before building

No data, guide or survey behind these; they are judgment.

- The already-here rule ships in slice 1, its messages in slice 2. Without it, a restore on Sam's own phone would duplicate every outfit.
- A download counts as a backup: the day and ids are remembered, and the page says to copy the file. Otherwise the reminder never goes away in such a browser.
- The reminder shows in "Your outfits", above the backup button, so the page still leads with one suggestion.
- If two outfits share a photo and one is deleted, a restore does not bring that one back: the photo is still on the phone.

### Risks

- Backup and restore load all photos at once. Try about 100 real-sized photos in a browser, and again for the small photos in slice 4.
- `main.ts` has no unit test: check its wiring in a real browser each slice.
- Check that the download works with `_headers` unchanged.
- Whether Android adds an ending to `.backup` is not known. AC-4 shows it; restore ignores the name.
- `backup.ts` reads files from outside: add it to `.github/security-paths.txt` in slice 1, which then needs a security review.

## Slices

| #   | State     | Branch                 | PR  |
| --- | --------- | ---------------------- | --- |
| 1   | merged    | `feat/outfit-backup-1` | #16 |
| 2   | merged    | `feat/outfit-backup-2` | #18 |
| 3   | merged    | `feat/outfit-backup-3` | #22 |
| 4   | merged    | `feat/outfit-backup-4` | #25 |
| 5   | in review | `feat/outfit-backup-5` |     |

## Next session

Start line: `Close docs/specs/outfit-backup.md once Sam has done AC-4 and AC-14`, in a new session from latest main.

Now: branch `feat/outfit-backup-5`, uncommitted none, last `pnpm check` passed, next action: merge slice 5's pull request and publish it. Then, once Sam reports AC-4 and AC-14, close the spec: mark slice 5 merged, record both, set the spec to `implemented`, move the lessons and follow-ups, and delete this file (`docs/specs/README.md` step 6). Follow-ups: read ids without photos, and Undo during a restore, see Lessons; five from `first-outfit`, below.

Read: this file, the spec, `docs/testing.md`, and Publishing in `packages/web/AGENTS.md` (Gotchas).

Follow-ups from `first-outfit`, for a slice here or a small fix:

- #5: after saving a photo from the "Nothing saved" message, that message stays until a warmth is tapped again.
- #5: if "Wear it" fails after another button was tapped, the page doesn't say so.
- #5: "No Cold outfit is free today" also shows when no Cold outfit was ever saved.
- #10: storage protection is asked for once, so a refusal before the app is installed is final. Consider asking again after installing.
- Replace the golden slice example (`AGENTS.md`, Golden slice) with this app's own first slice, in its own PR.

Lessons:

- Tests and docs count towards the 600-line cap. Slice 1 came to about 500, half of it tests.
- `AGENTS.md` is 7 bytes under its cap: trim before adding.
- A cloud session starts on Node 22: put Node 26 first on `PATH` in every command (`docs/setup.md`). It lists the agents in `.claude/agents/` only after its first turn; until then, start a general-purpose agent, with the model from the agent file, and tell it to read and follow that file.
- `refresh()` loads every photo only to count the outfits. Since slice 3 it needs their ids too, so the store would have to read keys only (`getAllKeys()`).
- Checked for slice 2 in desktop Chromium with `_headers` unchanged: 100 photos (100 MB) download in under a second, and restore on the same phone and on an empty one.
- 100 photos of about 1 MB each, in desktop Chromium: a backup or a restore took under 2 seconds. A phone is slower, and is not measured.
- To test in a real browser, replace `showSaveFilePicker` with one that returns a file from `navigator.storage.getDirectory()`.
- Saved outfits survived the update from slice 5 of `first-outfit`. In a test, call `registration.update()` and wait for the new cache before reloading, or the old version still shows.
- After a restore only the added outfits count as backed up. Those already here still count towards the reminder: their tags may differ from the file.
- Publishing: in Cloudflare's asset manifest, use the first 32 characters of each file's raw SHA-256 as its hash. Then only changed files need uploading.
- Checked for slice 3 in desktop Chromium: four outfits saved with the build of `main` survived the update, the fifth brought the reminder, and a backup removed it, also after reopening.
- Checked for slice 4 in desktop Chromium: outfits saved with the build of `main` survived the update, a changed tag cleared the suggestion and was kept after reopening, and a restore closed the list. 102 photos of 1,200 by 1,600 pixels listed in 0.2 seconds and were all decoded in 0.5. A phone's memory is not measured: the small photos are the full stored ones.
- Checked for slice 5 in desktop Chromium at 390 by 780 pixels: outfits saved with the build of `main` survived the update; a delete cleared the suggestion, updated the reminder and left the outfit out of the next backup; Undo brought back the same record; a restore took a waiting Undo away; a deleted outfit stayed gone after reopening; and with none left the backup button was off.
- Undo tapped while a restore of the same outfit is still running can store it twice: the restore drops the Undo only when it ends. The copy can be deleted by hand. Turn the Undo off when a restore starts, and on again if it fails.
- `main.ts` has no test for `refresh()` after a delete or Undo; it was checked in a real browser.
