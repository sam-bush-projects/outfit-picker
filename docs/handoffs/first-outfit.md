---
spec: docs/specs/first-outfit.md
---

# first-outfit: handoff

## Plan

Reviewed 2026-12-27 by the main session. `web/` means `packages/web/`. Reference package: `packages/web` in `sam-bush-projects/chin-up`.

### AC → test map

Every test sits inside `describe("first-outfit")`, in the file its criterion names. All are unit tests; pages use happy-dom, the store uses a fake IndexedDB. AC-5, AC-12 and AC-18 are live procedures.

### Invariants

| Invariant                                                                                       | Module               | Slices |
| ----------------------------------------------------------------------------------------------- | -------------------- | ------ |
| Tags, matching, order, 7-day rest, fallback order, `localDay()`                                 | `web/src/pick.ts`    | 1, 2   |
| Wear and Undo: `worn` is a local `YYYY-MM-DD` or `null`, written only through `store.setWorn()` | `web/src/store.ts`   | 1      |
| Temperature → warmth, position rounding                                                         | `web/src/weather.ts` | 3      |
| Stored photo size                                                                               | `web/src/photo.ts`   | 4      |

Pages call these and hold no copy of the rules.

### Contracts (fixed, so later slices don't edit slice 1's tests)

```ts
// pick.ts
type Occasion = "work" | "casual" | "going-out" | "exercise";
type Warmth = "warm" | "mild" | "cold";
type Photo = { bytes: ArrayBuffer; type: string };
type Outfit = { id: number; photo: Photo; occasion: Occasion; warmth: Warmth; worn: string | null };
localDay(now: Date): string; // local parts, never toISOString()
pick(outfits: Outfit[], occasion: Occasion, warmth: Warmth): Outfit[]; // tags only, saved order
// store.ts
openStore(factory?: IDBFactory): Promise<Store>;
// Store: add(Omit<Outfit, "id">), list(), setWorn(id, worn), close()
// save-page.ts and suggest-page.ts
mountSave(root, { store, today, readPhoto }); // today: () => string; readPhoto: (f: File) => Promise<Photo>
mountSuggest(root, { store, today });
```

### Slice 1: walking skeleton

More than 4 source files, because it sets up the package. It stays one slice: no part of it can be tried on a phone alone.

1. `web/package.json`, `web/tsconfig.json`, `web/vitest.config.ts`, from Chin Up. Keep `server.fs.strict: false`, or the harness e2e tests fail. Add `fake-indexeddb` at an exact version.
2. Tests: `pick.test.ts` (AC-3), `store.test.ts` (AC-2: close and reopen on one `new IDBFactory()`, compare bytes), `save.test.ts` (AC-1: inject `readPhoto`), `suggest-page.test.ts` (AC-4: one outfit worn before, one never, so Undo is proven for both).
3. `web/src/pick.ts`: the contract, plus the tag lists with their labels.
4. `web/src/store.ts`: one object store with an auto-increment `id`. Store `ArrayBuffer`, not `Blob`. Resolve writes on the transaction's `complete`; reject on `abort` with `tx.error`.
5. `web/src/dom.ts`: a small `el()` and a row-of-buttons helper.
6. `web/src/photo.ts`: `readPhoto()` re-encodes to an upright JPEG through a canvas, at full size, so location details are dropped from the first publish.
7. `web/src/save-page.ts`: inputs `take-photo` (`accept="image/*" capture="environment"`) and `choose-photos` (no `multiple` yet), then a preview and the two rows. Clear the pending photo before awaiting `add()`, so a double tap can't save twice. Reset the input's value. On failure show "Couldn't save".
8. `web/src/suggest-page.ts`: occasion, "How warm is it today?", then one photo with "Wear it" and "Show another". Keep the match list from when it was asked for. Plain "Nothing saved for this yet", and wrap round after the last; slice 2 replaces both. Revoke old object URLs.
9. `web/src/main.ts`, `web/index.html` (`noindex`), `web/src/style.css`: photo on top (`object-fit: contain`), buttons at the bottom, at least 48 px high, inside the safe area.
10. `web/public/_headers`: Chin Up's two lines (keep `no-transform`), plus `Content-Security-Policy: default-src 'self'; img-src 'self' blob:; connect-src 'self'`.
11. `web/wrangler.jsonc`: Worker `outfits-test`, domain `outfits-test.samuelbush.me`, `workers_dev` and `preview_urls` false.
12. Docs: `web/AGENTS.md`; `AGENTS.md` Status (keep the `- **Exists:**` prefix, under 18,000 bytes) and Architecture map; `packages/web/public/_headers` in `.github/security-paths.txt`; a Cloudflare row and an AC-5 row in `docs/setup.md`; the spec index says `approved (AC-5 pending after merge)`.

### Slice 2: rest and helpful answers

- `pick.ts` gains `suggest(outfits, occasion, warmth, today): { outfit, reason: string | null }[]`, which calls `pick()`. `pick()` and AC-3 stay as they are. Count days with `Date.UTC` on the date parts; 7 or more is rested.
- Clock change: use pairs that span one (10 → 17 March 2027, 25 March → 1 April 2027). Test `localDay()` late in the evening in a non-UTC zone.
- "Show another" walks the whole fallback list: rested outfits one step away, then resting exact matches.
- `suggest-page.ts`: the reason, "That's all of them", "Start again", the empty state. `main.ts` connects its two photo buttons to the save page's inputs.
- If the occasion has outfits but none can be offered, show "Nothing for Work and Cold yet" with the same two buttons.
- Settled before building:
  - With a rested exact match, the list holds rested exact matches only. The fallback list is used only when there is none.
  - One step away, both sides together: not worn yet first (saved order), then worn longest ago. Resting exact matches: worn longest ago first.
  - Reasons: "No Cold outfit is free today. This one is for Mild." for one step away; "You wore this today", "You wore this yesterday" or "You wore this 3 days ago" for a resting match; `null` for an exact rested match.
  - No outfits for the occasion: "Nothing saved for Work yet". After the last outfit: "That's all of them" and "Start again" only, no photo, also when there was a single outfit.
  - `mountSuggest(root, { store, today, addPhoto })`, with `addPhoto?: (from: "take-photo" | "choose-photos") => void`, optional so AC-4's test stays as it is. `main.ts` clicks the input with that id.
  - Saving bug: "Show another" is disabled while "Wear it" saves. If an occasion or a warmth is tapped meanwhile, the late result never replaces the new answer. The same holds for Undo, and for two quick warmth taps (the last one wins). Prove it in `suggest-page.test.ts` with a store whose `setWorn` resolves when the test says so, inside `it("AC-4: …")`.
  - The missing favicon waits for slice 5, which adds the icons.

### Slice 3: today's weather

- First, try one Open-Meteo request from a browser page.
- `weather.ts`: `warmthFor(value: unknown)`, `forecastUrl(lat, lon)`, `todaysHigh({ geolocation, fetch })`. `setTimeout` with an `AbortController`. Start the 5 seconds after permission is given.
- If permission is already granted, get the weather when an occasion is tapped. Never ask on opening.
- `suggest-page.ts`: "Use my location", the temperature in °C and °F, the credit link. The three buttons stay visible, and a late answer never replaces a tapped warmth.
- `_headers`: `connect-src 'self' https://api.open-meteo.com`. Add `packages/web/src/weather.ts` to `.github/security-paths.txt`. An AC-12 row in `docs/setup.md`; the spec index.
- Settled before building:
  - Open-Meteo's own source turns CORS on for GET, so a browser page may call it. The cloud session could not reach the service: AC-12 proves it live.
  - Location and the request get 5 seconds each. The browser starts the first one after permission, and it accepts a position up to an hour old.
  - The high is kept for the day it was fetched, so another occasion needs no new request. A new day asks again.
  - A late answer is ignored after any later tap except "Use my location", so it never takes away an Undo.

### Slice 4: many old photos

- `photo.ts`: `fitSize(width, height)`, used by `readPhoto()`.
- `save-page.ts`: `multiple`, a queue, "n of m", and an error that names the photo and the reason, then moves on.
- Tests: a `readPhoto` that rejects for photo 2; a store whose `add` rejects with `QuotaExceededError`; reopen the same `IDBFactory` for "closed after the first".
- Settled before building:
  - The queue holds `File`s and reads them one at a time, so many photos never sit in memory together. A photo is read when its turn comes.
  - "1 of 3" shows beside the preview only when more than one photo was chosen. An unreadable photo keeps its number: after photo 1 of 3 the page shows "3 of 3".
  - The status line survives the move to the next photo. Unreadable: `Couldn't open photo 2 of 3 (NAME). It may be damaged or a type this phone can't show.` Not stored: `Couldn't save photo 2 of 3 (NAME). Your phone is out of space.` for a `QuotaExceededError`, else `Couldn't save photo 2 of 3 (NAME). Please try again.` With one photo, "the photo" replaces "photo 2 of 3 (NAME)".
  - Messages of one batch add up, so a second failure never hides the first. The next choice of photos clears them. "Saved" shows after a save when no failure is left. When a tapped-again photo saves, its own message goes.
  - When a photo isn't stored and more are waiting, the page moves on. With none waiting, the photo and its buttons stay, so another tap tries again, as today.
  - Choosing photos again, or taking one, replaces the photos still waiting, as today. A slow read of a replaced photo is ignored; a save that fails after that is still named, as "an earlier photo (NAME)".
  - Only `choose-photos` gets `multiple`. The camera photo keeps today as its worn date.
  - `fitSize(width, height): { width, height }` rounds to whole pixels, at least 1, and never enlarges. `readPhoto()` draws at that size with `imageSmoothingQuality = "high"`.

### Slice 5: home screen and offline

- `install.test.ts` in the `node` environment runs Vite's `build()` into a temp dir. Set `testTimeout` to 30 s.
- Manifest, two icons, and a build plugin that writes `sw.js` with the built files and a cache name made from the content. Cache `/`, not `/index.html`. Same-origin GETs only.
- `protect.ts` wraps `store.add()` and calls `navigator.storage.persist()` after the first save. Remember "asked" in `localStorage`: Sam already has outfits by then, so an empty store is no test.
- An AC-18 row in `docs/setup.md`; the spec index.
- Settled before building:
  - `web/vite.config.ts` uses `offline()` from `web/offline.ts`. After the files are written, `public/` included, it lists every file in the output except `_headers` and `sw.js`, with `index.html` as `/`, and writes `sw.js`. The cache name is `outfit-picker-` plus a SHA-256 prefix of the paths and contents, so the same files give the same `sw.js`.
  - The worker: `install` stores all files with `cache: "reload"`, then `skipWaiting()`. `activate` deletes the other `outfit-picker-` caches, then `clients.claim()`. `fetch` answers same-origin GETs from its own cache first (`ignoreSearch`), then the network. It never touches the weather request, and never stores anything after `install`.
  - So a new version shows the second time the app is opened after a publish. No update message in this slice.
  - `main.ts` registers `/sw.js` in a build only (`import.meta.env.PROD`), and ignores a failure: the app works without it.
  - `web/public/manifest.webmanifest`: `name` "Outfit Picker", `id`, `start_url` and `scope` `/`, `display` `standalone`, icons `icon-192.png` and `icon-512.png` with `purpose` `any maskable` (artwork inside the middle 80%). `index.html` links the manifest and uses `icon-192.png` as its favicon. The main session draws the icons.
  - `protect.ts`: `protectOnSave(store: Store, deps: { persist?: () => Promise<boolean>; memory: () => Pick<globalThis.Storage, "getItem" | "setItem"> }): Store`. After an `add()` that worked, it calls `persist` unless `memory()` holds `asked-to-protect`, and sets that before calling. A failed `add()` asks nothing. A refusal, a rejection, a missing `persist` or a `memory()` that throws never fails or delays the save. If `memory()` throws, it asks at most once per opening.
  - The AC-16 test runs the built `sw.js` in `node:vm` with fake caches: install, then go offline and request `/` and every built file. It also proves that a weather request and a POST are left alone.

### Risks

- AC-5: slice 1 has no rest or order, so the two photos need different tags.
- An upload that doesn't use Wrangler may not apply `_headers`. After each publish check the live headers, and compare the live HTML with `dist/index.html`.
- happy-dom does no layout: check pages in a real browser at phone size. Run `pnpm test:e2e` before pushing slices 1 and 5.
- Replacing the golden slice example with this one is its own PR.

## Slices

| #   | State     | Branch                | PR  |
| --- | --------- | --------------------- | --- |
| 1   | merged    | `feat/first-outfit-1` | #3  |
| 2   | merged    | `feat/first-outfit-2` | #5  |
| 3   | merged    | `feat/first-outfit-3` | #6  |
| 4   | merged    | `feat/first-outfit-4` | #8  |
| 5   | in review | `feat/first-outfit-5` |     |

## Next session

Start line: `Write a spec for outfit-backup`, in a new session from latest main, once slice 5 has merged. It is the last slice here; `outfit-backup` comes next (spec, Scope).

Now: branch `feat/first-outfit-5`, uncommitted none, last `pnpm check` passed, next action: queue slice 5's pull request, then publish it. Then only Sam's phone tests (AC-5, AC-12, AC-18) are left.

Read: this file, the spec, `docs/testing.md`.

Queueing: an agent queues its own green pull request with `pnpm pr:queue` (spec, Decisions).

Publishing: after the merge, upload `dist` with the Cloudflare connector: an assets upload session, the files, then a `PUT` of the script with `assets.jwt` and the text of `_headers` in `assets.config._headers`. Compare each file's SHA-256 with `dist` before uploading, then check the live files and headers.

Lessons:

- A cloud session starts on Node 22. Install Node 26 and put it first on `PATH` in every command, or `pnpm` refuses to run.
- Saved outfits must survive each publish. In a real browser, save with the build of `main`, serve the new build at the same address, and check that the outfits are still there.
- `AGENTS.md` is 7 bytes under its cap: trim before adding.
- Tests count towards the 600-line cap: ask the `test-writer` for tables (`it.each`) from the start.
- The status line sits above the photo: below the buttons, a phone's screen cuts it off.
- To see the real "out of space" error, run Chromium with its profile on a 40 MB `tmpfs` and save large photos. DevTools' quota override had no effect.
- A cloud session lists the agents in `.claude/agents/` only after its first turn. Until then, start a general-purpose agent, with the model from the agent file, and tell it to read and follow that file.
- After a publish, the first opening still shows the old version and fetches the new one; the next opening shows it. Check a publish with a fresh browser profile, or open the page twice.
- To test offline in a real browser: serve the build with the lines of `_headers`, open it once, stop the server, and open it again with the same profile.
