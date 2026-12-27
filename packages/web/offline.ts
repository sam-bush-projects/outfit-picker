import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import type { Plugin } from "vite";

const PREFIX = "outfit-picker-";

// The service worker, after its CACHE and FILES lines. It stores nothing after `install`.
const WORKER = `
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // "reload" skips the browser's own cache, so no file of an earlier version gets in.
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => names.filter((name) => name.startsWith("${PREFIX}") && name !== CACHE))
      .then((old) => Promise.all(old.map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  // The weather and anything else from outside is left to the browser.
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(request, { ignoreSearch: true, ignoreVary: true }))
      .then((kept) => kept ?? fetch(request)),
  );
});
`;

/** Writes `sw.js` after a build, with every built file to keep for use without a connection. */
export function offline(): Plugin {
  let out = "";
  return {
    name: "offline",
    apply: "build",
    configResolved: ({ root, build }) => {
      out = resolve(root, build.outDir);
    },
    // By now every file is written, those from `public/` too.
    closeBundle: async () => {
      const entries = await readdir(out, { recursive: true, withFileTypes: true });
      const paths = entries
        .filter((entry) => entry.isFile())
        .map((entry) => relative(out, join(entry.parentPath, entry.name)).split(sep).join("/"))
        // `_headers` is read by the host and never served.
        .filter((path) => path !== "_headers" && path !== "sw.js")
        .sort();
      const hash = createHash("sha256");
      const files: string[] = [];
      for (const path of paths) {
        const content = await readFile(join(out, path));
        hash.update(`${path}\0${content.length}\0`).update(content);
        files.push(path === "index.html" ? "/" : `/${path}`);
      }
      const name = PREFIX + hash.digest("hex").slice(0, 16);
      const head = `const CACHE = "${name}";\nconst FILES = ${JSON.stringify(files)};\n`;
      await writeFile(join(out, "sw.js"), head + WORKER);
    },
  };
}
