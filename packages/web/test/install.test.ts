// @vitest-environment node
import { IDBFactory } from "fake-indexeddb";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { protectOnSave } from "../src/protect.js";
import { openStore } from "../src/store.js";

const ORIGIN = "https://app.test";
let dist = "";
beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), "outfit-dist-"));
  const root = fileURLToPath(new URL("..", import.meta.url));
  vi.stubEnv("NODE_ENV", "production"); // As it ships: Vitest's "test" gives a dev build.
  await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
  vi.unstubAllEnvs();
}, 30_000);
afterAll(() => rm(dist, { recursive: true, force: true }));

const built = (path: string) => readFile(join(dist, path === "/" ? "index.html" : path));
async function files() {
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => `/${relative(dist, join(entry.parentPath, entry.name))}`)
    .filter((path) => path !== "/_headers" && path !== "/sw.js")
    .map((path) => (path === "/index.html" ? "/" : path))
    .sort();
}

class Req {
  url: string;
  method: string;
  cache: string;
  constructor(input: string | Req, init: { method?: string; cache?: string } = {}) {
    this.url = new URL(typeof input === "string" ? input : input.url, ORIGIN).href;
    this.method = init.method ?? "GET";
    this.cache = init.cache ?? (typeof input === "string" ? "default" : input.cache);
  }
}

/** Runs the built `sw.js` with a fake network and fake caches. */
async function worker() {
  const net = { online: true, modes: [] as string[] };
  const fetch = async (input: string | Req, init?: { cache?: string }) => {
    const request = new Req(input, init);
    if (!net.online) throw new TypeError("offline");
    net.modes.push(init?.cache ?? request.cache);
    const body = await built(new URL(request.url).pathname).catch(() => null);
    return new Response(body ?? "from network", { status: body ? 200 : 404 });
  };
  const stores = new Map<string, Map<string, Response>>();
  const match = (name: string, input: string | Req, options?: { ignoreSearch?: boolean }) => {
    const url = new URL(new Req(input).url);
    if (options?.ignoreSearch) url.search = "";
    return stores.get(name)?.get(url.href)?.clone();
  };
  const open = async (name: string) => {
    const kept = stores.get(name) ?? new Map<string, Response>();
    stores.set(name, kept);
    const put = async (input: string | Req, response: Response) => {
      kept.set(new Req(input).url, response);
    };
    const addAll = async (inputs: (string | Req)[]) => {
      for (const input of inputs) {
        const response = await fetch(input);
        if (!response.ok) throw new TypeError("addAll: not found");
        await put(input, response);
      }
    };
    return { put, addAll, match: async (i: string | Req, o?: object) => match(name, i, o) };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
    match: async (input: string | Req, options?: object) =>
      [...stores.keys()].map((name) => match(name, input, options)).find(Boolean),
  };
  const listeners: Record<string, (event: object) => void> = {};
  const self = {
    addEventListener: (type: string, listener: (event: object) => void) => {
      listeners[type] = listener;
    },
    skipWaiting: vi.fn(async () => {}),
    clients: { claim: vi.fn(async () => {}) },
    location: new URL(`${ORIGIN}/sw.js`),
  };
  const globals = { self, caches, fetch, Request: Req, Response, URL, location: self.location };
  runInNewContext(String(await built("/sw.js")), globals);

  const fire = async (type: "install" | "activate") => {
    const waits: Promise<unknown>[] = [];
    listeners[type]!({ waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits);
  };
  // `undefined` when the worker leaves the request to the browser.
  const ask = async (url: string, method = "GET") => {
    let answer: Promise<Response> | undefined;
    const respondWith = (response: Promise<Response>) => (answer = Promise.resolve(response));
    listeners.fetch!({ request: new Req(url, { method }), respondWith, waitUntil: () => {} });
    return answer && (await answer);
  };
  return { net, stores, self, fire, ask, open };
}

// Width and height from a PNG's first chunk.
const pngSize = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

function remembering() {
  const kept = new Map<string, string>();
  const setItem = (key: string, value: string) => void kept.set(key, value);
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem };
  return () => storage;
}
async function protect(persist?: () => Promise<boolean>, memory = remembering()) {
  const factory = new IDBFactory();
  const deps = { ...(persist && { persist }), memory };
  const reopen = async (installed = false) =>
    protectOnSave(await openStore(factory), { ...deps, installed });
  return { store: await reopen(), reopen };
}
const outfit = {
  photo: { bytes: new ArrayBuffer(1), type: "image/jpeg" },
  occasion: "work",
  warmth: "cold",
  worn: null,
} as const;
const pause = () => new Promise((done) => setTimeout(done, 20));

describe("first-outfit", () => {
  it("AC-16: the page links a manifest with a name, standalone display and icons", async () => {
    const link = String(await built("/")).match(/<link[^>]*rel="manifest"[^>]*>/)?.[0];
    expect(link, "index.html links a manifest").toBeDefined();
    const manifest = JSON.parse(String(await built(link!.match(/href="([^"]+)"/)![1]!)));
    expect(manifest).toMatchObject({ name: "Outfit Picker", display: "standalone" });
    expect(manifest).toMatchObject({ id: "/", start_url: "/", scope: "/" });
    for (const size of [192, 512]) {
      const icon = manifest.icons.find((i: { sizes: string }) => i.sizes === `${size}x${size}`);
      expect(icon).toMatchObject({ purpose: "any maskable" });
      expect(pngSize(await built(new URL(icon.src, ORIGIN).pathname))).toEqual([size, size]);
    }
  });

  it("AC-16: the built app registers the service worker", async () => {
    const script = (await files()).find((path) => path.endsWith(".js"))!;
    expect(String(await built(script))).toMatch(/\.register\(["'`]\/sw\.js["'`]\)/);
  });

  it("AC-16: the service worker keeps every built file for use without a connection", async () => {
    const sw = await worker();
    await (await sw.open("another-app")).put("/", new Response("not ours"));
    await sw.fire("install");
    expect(sw.self.skipWaiting).toHaveBeenCalled();
    expect(new Set(sw.net.modes)).toEqual(new Set(["reload"]));
    sw.net.online = false;
    const expected = await files();
    expect(expected).toEqual(expect.arrayContaining(["/", "/icon-512.png"]));
    for (const path of [...expected, "/?from=home"]) {
      const answer = await sw.ask(path);
      const body = Buffer.from(await answer!.arrayBuffer());
      expect(body.equals(await built(path.split("?")[0]!)), path).toBe(true);
    }
    const [name] = [...sw.stores.keys()].filter((key) => key.startsWith("outfit-picker-"));
    const kept = [...sw.stores.get(name!)!.keys()].map((url) => new URL(url).pathname);
    expect(kept.sort()).toEqual(expected);
  });

  it("AC-16: it deletes only its old caches and leaves other requests alone", async () => {
    const sw = await worker();
    await sw.open("outfit-picker-old");
    await sw.open("another-app");
    await sw.fire("install");
    await sw.fire("activate");
    const names = [...sw.stores.keys()];
    expect(names).toHaveLength(2);
    expect(names).toContain("another-app");
    expect(names).not.toContain("outfit-picker-old");
    expect(sw.self.clients.claim).toHaveBeenCalled();
    const count = () => [...sw.stores.values()].map((kept) => kept.size);
    const before = count();
    expect(await sw.ask("https://api.open-meteo.com/v1/forecast?latitude=52.5")).toBeUndefined();
    expect(await sw.ask("/", "POST")).toBeUndefined();
    expect(await (await sw.ask("/not-built"))!.text()).toBe("from network");
    expect(count()).toEqual(before);
  });

  it("AC-17: protection is asked for once, after the first save and not on opening", async () => {
    const memory = remembering();
    const persist = vi.fn(async () => {
      expect(memory().getItem("asked-to-protect")).not.toBeNull();
      return true;
    });
    const { store, reopen } = await protect(persist, memory);
    await store.list();
    expect(persist).not.toHaveBeenCalled();
    // A photo that can't be stored: a real failure of the real store.
    await expect(store.add({ ...outfit, photo: (() => {}) as never })).rejects.toThrow();
    await pause();
    expect(persist).not.toHaveBeenCalled();
    await store.add(outfit);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    await store.add(outfit);
    const again = await reopen();
    await again.add(outfit);
    await pause();
    expect(persist).toHaveBeenCalledTimes(1);
    expect(await again.list()).toHaveLength(3);
  });

  it("AC-22: asked before installing, it asks once more when opened from the home screen", async () => {
    const persist = vi.fn(async () => false);
    const { store, reopen } = await protect(persist);
    await store.add(outfit);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    await reopen();
    await pause();
    expect(persist).toHaveBeenCalledTimes(1); // Opened in the browser again.
    const installed = await reopen(true);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(2));
    await installed.add(outfit);
    await (await reopen(true)).add(outfit);
    await (await reopen()).add(outfit);
    await pause();
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it("AC-22: installed before anything is saved, it asks once, after the first save", async () => {
    const persist = vi.fn(async () => false);
    const { reopen } = await protect(persist);
    const installed = await reopen(true);
    await pause();
    expect(persist).not.toHaveBeenCalled();
    await installed.add(outfit);
    await (await reopen(true)).add(outfit);
    await pause();
    expect(persist).toHaveBeenCalledTimes(1);
  });

  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  type Row = [string, (() => Promise<boolean>)?, (() => never)?];
  it.each<Row>([
    ["the browser refuses", async () => false],
    ["the browser rejects", () => Promise.reject(new Error("no"))],
    ["the browser never answers", () => new Promise<boolean>(() => {})],
    ["the browser can't be asked"],
    ["memory can't be used", async () => true, blocked],
  ])("AC-17: saving still works when %s", async (_, answer, memory) => {
    const persist = answer && vi.fn(answer);
    const { store } = await protect(persist, memory);
    await store.add(outfit);
    await store.add(outfit);
    await pause();
    expect(await store.list()).toHaveLength(2);
    expect(persist?.mock.calls.length ?? 0).toBeLessThanOrEqual(1);
  });
});

describe("outfit-backup", () => {
  it("AC-1: protection is also asked for after outfits are restored", async () => {
    const persist = vi.fn(async () => true);
    const { store } = await protect(persist);
    await store.addAll([outfit, outfit]);
    await vi.waitFor(() => expect(persist).toHaveBeenCalledTimes(1));
    expect(await store.list()).toHaveLength(2);
  });
});
