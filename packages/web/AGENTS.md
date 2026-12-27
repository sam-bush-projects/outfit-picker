# packages/web

The Outfit Picker web app: static TypeScript built with Vite. No server; photos stay in the phone's browser.

Run `pnpm --filter @ai-bootstrap/web dev` (or `build`, `test`, `typecheck`).

## Map

- `src/pick.ts`: tags, matching, order, the 7-day rest, the fallback list and `localDay()`; pages keep no copy. `src/store.ts`: IndexedDB, photos as `ArrayBuffer`; worn dates change only through `setWorn()`.
- `src/suggest-page.ts`, `src/save-page.ts`: the page's two areas, mounted by `src/main.ts`. `src/photo.ts`: re-encodes a photo, dropping details such as location.
- `public/_headers`: `noindex`, `no-transform`, and a policy that blocks outside requests. `wrangler.jsonc`: the test Worker.
- `docs/specs/first-outfit.md`: `test/pick.test.ts`, `test/store.test.ts`, `test/save.test.ts`, `test/suggest-page.test.ts`.

## Gotchas

- happy-dom does no layout: check CSS in a real browser at phone size, light and dark.
- Publishing: Claude uploads `dist` to the Worker `outfits-test` (`outfits-test.samuelbush.me`). An upload that skips Wrangler may not apply `_headers`: check the live headers, and compare the live HTML with `dist/index.html`.
