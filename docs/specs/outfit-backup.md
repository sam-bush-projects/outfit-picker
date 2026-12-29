---
status: draft # draft | approved | implemented | superseded
phase: product # harness | product
packages: [web]
evidence-date: 2026-12-29 # the day the sources were read
---

# outfit-backup: keep outfits safe, and fix or remove them

## Problem

Saved outfits exist only in the browser on Sam's phone. A lost phone or cleared browser data loses them all, and a wrong tag can't be fixed. This has to work before Sam starts a month of daily use.

## Scope

**In:**

- Saving every outfit to one backup file, and bringing them back from it.
- A reminder to save a backup.
- Seeing the saved outfits, changing an outfit's tags, and deleting one.

**Out:** (each item says where it goes instead)

- Automatic or scheduled backups, and accounts → not planned (`docs/briefs/outfit-picker.md`).
- A password on the backup file → the launch spec, with the privacy page.
- Replacing an outfit's photo → not needed: delete it and save the new one.
- Changing the day an outfit was worn → a later spec, if Sam misses it.
- iPhone testing → the launch spec.

## Behaviour

**Page**

- A third area, "Your outfits", sits below "What to wear" and "Save an outfit". It opens with no photos, only buttons and the day of the last backup, so the page still leads with one suggestion.

**Backing up**

- "Save a backup" opens the phone's own save screen with the name `outfits-YYYY-MM-DD.backup` filled in. Sam picks the place.
- The file holds every photo, its tags and its worn day. It is not encrypted: anyone who can open the file can get the photos. The page says so in one line.
- "Backed up 12 outfits" shows only after the whole file is written, and the day is remembered. Closing the save screen changes nothing.
- On a browser without that save screen, the file goes to Downloads, and the page says to copy it off the phone.
- The app itself still sends no photo anywhere. The security header does not change.

**Restoring**

- "Restore a backup" opens the phone's file screen. The whole file is checked first, then all its outfits are saved in one step: all of them or none.
- An outfit whose photo is already on the phone is skipped, and the phone's tags and worn day stay. The page says "Added 9 outfits. 3 were already here."
- An outfit deleted after the backup was made comes back.
- A file that is not a backup, is cut short, or comes from a newer version changes nothing, and the page says which.

**File format**

- One line of JSON (format name, version 1, and each outfit's tags, worn day, photo type and photo size in bytes), a newline, then the photos' bytes in the same order. The sizes must add up to the rest of the file.

**Seeing, changing, deleting**

- "See my outfits" shows the four occasions. A tap on one shows its outfits as small photos, newest first.
- A tap on a photo shows it large, with its occasion, warmth and the day it was last worn. A tap on another occasion or warmth saves at once.
- "Delete" removes the outfit at once and shows "Deleted" with an Undo.
- After a change, a delete or a restore, any suggestion on the page is cleared, so an old answer can't be tapped.

## Acceptance criteria

- **AC-1:** Given three outfits, one worn and two with the same photo but other tags, when they are backed up and the file is restored on an empty phone, then all three are stored with the same photo bytes, photo types, tags and worn days. — `packages/web/test/backup.test.ts`
- **AC-2:** Given 29 December 2026 and two outfits, when "Save a backup" is tapped, then the save screen is asked for `outfits-2026-12-29.backup`, and "Backed up 2 outfits" shows only after the file is closed; given the save screen is dismissed, then no message and no backup day appear; given no outfits, then the button is disabled. — `packages/web/test/backup-page.test.ts`
- **AC-3:** Given a photo, an empty file, a backup cut short by one byte, a backup with an unknown tag, or one with version 2, when it is restored, then nothing is stored and the page says "This isn't an Outfit Picker backup", "This backup is damaged" or "This backup needs a newer version of the app". — `packages/web/test/backup.test.ts`
- **AC-4 (live procedure):** Given slice 1 is published, when Sam taps "Save a backup" on the phone, saves it to Google Drive, opens the address in an incognito tab, restores that file and taps a saved outfit's tags, then the outfit is suggested. — results recorded below.
- **AC-5:** Given a phone with outfit A tagged Work and a backup that holds A tagged Casual, and B, when it is restored, then B is added, A stays Work, and the page says "Added 1 outfit. 1 was already here."; given it is restored again, then nothing is added. — `packages/web/test/backup.test.ts`
- **AC-6:** Given the phone runs out of space during a restore, then none of the file's outfits are stored, earlier ones are unchanged, and the page says "Your phone is out of space". — `packages/web/test/backup.test.ts`
- **AC-7:** Given a browser without the save screen, when "Save a backup" is tapped, then the file is downloaded and the page says to copy it off the phone; given writing fails, then the page says "Couldn't save the backup" and the earlier backup day stays. — `packages/web/test/backup-page.test.ts`
- **AC-8:** Given four outfits saved since the last backup, or since the start, then no reminder shows; given five, then the page says "5 outfits aren't in a backup" with "Save a backup"; given a backup is then saved, then the reminder is gone, also after the page is opened again. — `packages/web/test/backup-page.test.ts`
- **AC-9:** Given an empty phone, when a backup of 20 outfits is restored, then no reminder shows; given the browser's small settings storage can't be used, then backing up and restoring still work. — `packages/web/test/backup-page.test.ts`
- **AC-10:** Given two Work outfits and one Casual, when "See my outfits" and Work are tapped, then two photos show, newest first, and none before Work is tapped; given an occasion with none, then the page says so. — `packages/web/test/outfits-page.test.ts`
- **AC-11:** Given a Work and Cold outfit worn on 1 December, when Mild is tapped, then it is stored as Work and Mild with the same photo and worn day, and any suggestion on the page is cleared; given the save fails, then the old tag shows again with "Couldn't save". — `packages/web/test/outfits-page.test.ts`
- **AC-12:** Given an outfit, when "Delete" is tapped, then it is gone from the list, the suggestions and the next backup; when Undo is tapped, then it is back with the same photo, tags and worn day. — `packages/web/test/outfits-page.test.ts`
- **AC-13:** Given deleting fails, then the outfit stays and the page says "Couldn't delete"; given a suggestion of that outfit is showing, when it is deleted, then the suggestion is cleared. — `packages/web/test/outfits-page.test.ts`
- **AC-14 (live procedure):** Given slice 5 is published, when Sam changes the warmth of one outfit, deletes another, taps Undo, then deletes it again, closes the app and opens it, then the change is kept and the deleted outfit is gone. — results recorded below.

## Slices

| #   | ACs                    | What ships                                                                                                   | Est. core lines |
| --- | ---------------------- | ------------------------------------------------------------------------------------------------------------ | --------------- |
| 1   | AC-1, AC-2, AC-3, AC-4 | Walking skeleton: save every outfit to a file and restore it. Stays one slice: neither half is proven alone. | 380             |
| 2   | AC-5, AC-6, AC-7       | Restoring next to existing outfits, and clear answers when saving or restoring fails.                        | 220             |
| 3   | AC-8, AC-9             | The reminder to save a backup.                                                                               | 150             |
| 4   | AC-10, AC-11           | Seeing saved outfits by occasion, to fix a wrong tag.                                                        | 280             |
| 5   | AC-12, AC-13, AC-14    | Deleting an outfit, with Undo.                                                                               | 170             |

## Open questions

- **Where does the backup go?** → default: A.

  | Option                                                                | Basis              | Evidence                                                                                                                                                  | Source                                                           |
  | --------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
  | **A. The phone's save screen, where Sam picks a place (recommended)** | practice, judgment | Chrome on Android has it since version 132. A copy off the phone survives losing it. That Google Drive is offered there is not confirmed: AC-4 checks it. | https://developer.chrome.com/blog/new-in-chrome-132              |
  | B. Always the Downloads folder                                        | judgment           | Works in every browser, but the file is lost with the phone unless Sam copies it.                                                                         |                                                                  |
  | C. The share menu                                                     | practice           | Browsers share only listed file types: photos, PDF and text among them, no general data file. The backup would have to pose as a text file.               | https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share |

- **When does the app remind you to back up?** → default: A.

  | Option                                                       | Basis    | Evidence                                                             | Source |
  | ------------------------------------------------------------ | -------- | -------------------------------------------------------------------- | ------ |
  | **A. After 5 outfits that aren't in a backup (recommended)** | judgment | It appears only when there is something to lose, and stays one line. |        |
  | B. Once a month                                              | judgment | Easy to predict, but it nags when nothing is new.                    |        |

- **What does restoring do when the phone already has outfits?** → default: A.

  | Option                                                             | Basis    | Evidence                                                               | Source |
  | ------------------------------------------------------------------ | -------- | ---------------------------------------------------------------------- | ------ |
  | **A. Add the missing ones and leave the rest alone (recommended)** | judgment | It can't lose anything. An outfit deleted since the backup comes back. |        |
  | B. Replace everything with the backup                              | judgment | An exact copy, but it deletes outfits saved after the backup.          |        |

- **How does deleting guard against a slip?** → default: A.

  | Option                                         | Basis    | Evidence                                              | Source |
  | ---------------------------------------------- | -------- | ----------------------------------------------------- | ------ |
  | **A. Delete at once, with Undo (recommended)** | judgment | The same as "Wear it", and one tap less.              |        |
  | B. Ask "Are you sure?" first                   | judgment | Safer after the page is closed, but a tap every time. |        |

## Decisions

Product-owner decisions, dated.

- 2026-12-27, from the agreed brief: photos stay on the phone, with no accounts or online photo storage; the app saves and restores a backup file and reminds you to save one; outfits can be edited and deleted; one suggestion, not a gallery, so the list of outfits stays closed until it is asked for.
- 2026-12-27: agents queue their own pull requests (`first-outfit`, Decisions).

## Dependencies

- Brief: [outfit-picker](../briefs/outfit-picker.md).
- [first-outfit](first-outfit.md): the store, the tags and the page's areas. The stored data keeps its shape, so saved outfits survive the update.
- Save screen: `showSaveFilePicker()`, [in Chrome for Android since 132](https://developer.chrome.com/blog/new-in-chrome-132). On Android [a file is not replaced in one step](https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c/m/LUOy9WHHBQAJ), so a failed save can leave a cut-off file; AC-3 catches it on restore.
- Publishing: Sam's Cloudflare connection, to `outfits-test.samuelbush.me`, after each slice.

## Live procedure results

Filled in after merge for any live-procedure criterion: date, command, result, link.

- **AC-4:** pending.
- **AC-14:** pending.
