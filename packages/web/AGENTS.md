# packages/web

The Outfit Picker web app: static TypeScript built with Vite. No server; photos stay in the phone's browser.

Run `pnpm --filter @ai-bootstrap/web dev` (or `build`, `test`, `typecheck`).

## Map

- `src/pick.ts`: tags, matching, order, the 7-day rest, the fallback list and `localDay()`; pages keep no copy. `src/store.ts`: IndexedDB, photos as `ArrayBuffer`; `ids()` counts without loading photos; worn dates change only through `setWorn()`; `setTags()` changes tags; `remove()` deletes and gives the record; `addAll()` saves all or none; `outOfSpace()` tells a full phone from other failed writes.
- `src/backup.ts`: the backup file's format, its checks and refusal messages, which outfits are already here, and when to remind of a backup. `src/backup-page.ts`: the "Your outfits" area; it remembers the last backup's day and which outfits are in a backup; with no save screen it downloads the file, and after a restore it clears the suggestion.
- `src/outfits-page.ts`: in that area, the saved outfits by occasion, to fix a wrong tag or delete one, with Undo, which is off while a restore runs; closed until asked for, and closed again after a restore.
- `src/suggest-page.ts`, `src/save-page.ts`: two of the page's areas, mounted by `src/main.ts`; chosen photos are read and saved one at a time. `src/photo.ts`: re-encodes a photo to at most 1,600 pixels on the long side, dropping details such as location.
- `src/weather.ts`: today's high from Open-Meteo and the warmth it means; only the position to one decimal place leaves the phone.
- `src/protect.ts`: after the first save, asks the browser once to protect its storage, and once more when the app is first opened from the home screen. `offline.ts` (used by `vite.config.ts`): writes `sw.js`, which keeps every built file for use without a connection. `public/manifest.webmanifest` and the icons: adding to the home screen.
- `public/_headers`: `noindex`, `no-transform`, and a policy that blocks outside requests, Open-Meteo's forecast aside. `wrangler.jsonc`: the test Worker.
- `docs/specs/first-outfit.md`: `test/pick.test.ts`, `test/store.test.ts`, `test/save.test.ts`, `test/photo.test.ts`, `test/suggest-page.test.ts`, `test/weather.test.ts`, `test/install.test.ts`, `test/main.test.ts`.
- `docs/specs/outfit-backup.md`: `test/backup.test.ts`, `test/backup-page.test.ts`, `test/outfits-page.test.ts`, and the `outfit-backup` cases in `test/store.test.ts`, `test/suggest-page.test.ts` and `test/main.test.ts`.

## Gotchas

- happy-dom does no layout: check CSS in a real browser at phone size, light and dark.
- Publishing: Claude uploads `dist` to the Worker `outfits-test` (`outfits-test.samuelbush.me`) with the Cloudflare connector, after the merge: an assets upload session, the files, then a `PUT` of the script with `assets.jwt` and the text of `_headers` in `assets.config._headers`. In the asset manifest, use the first 32 characters of each file's raw SHA-256 as its hash: then only changed files are uploaded. Compare each file's SHA-256 with `dist` before uploading. An upload that skips Wrangler may not apply `_headers`: check the live headers, and compare the live HTML with `dist/index.html`.
- After a publish, the first opening still shows the old version; the next one shows the new one. Check with a fresh browser profile, or open the page twice.
- Saved outfits must survive each publish. In a real browser, save with the build of `main`, serve the new build at the same address, and check that the outfits are still there. Call `registration.update()` and wait for the new cache before reloading, or the old version still shows.
- To test offline: serve the build with the lines of `_headers`, open it once, stop the server, and open it again with the same profile.
- To see the real "out of space" error, run Chromium with its profile on a 40 MB `tmpfs` and save large photos. DevTools' quota override has no effect.
- To test a backup in a real browser, replace `showSaveFilePicker` with one that returns a file from `navigator.storage.getDirectory()`, or remove it to get a download.
- Speed, in desktop Chromium: 100 photos of about 1 MB back up or restore in under 2 seconds. 102 photos of 1,200 by 1,600 pixels list in 0.2 seconds and are all decoded in 0.5. A phone is slower, and is not measured.
- If two outfits share a photo and one is deleted, a restore does not bring that one back: `missing()` compares photos only, and the photo is still on the phone.
- After a restore, only the added outfits count as backed up: the tags of those already here may differ from the file. Undo of a delete keeps the outfit's id, or the reminder would count it as new.
- `main.ts` has no test for updating the reminder and the backup button after a delete or Undo: check it in a real browser.
- The status line sits above the photo: below the buttons, a phone's screen cuts it off.
- Estimating a slice: count its tests too. In `first-outfit` slices 2 to 5 they were 1.6 to 2.9 times the source lines. Write them as tables (`it.each`) from the start.
