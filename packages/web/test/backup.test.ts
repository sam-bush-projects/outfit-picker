import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { encodeBackup } from "../src/backup.js";
import type { Outfit } from "../src/pick.js";
import { openStore } from "../src/store.js";
import { mount } from "./backup-mount.js";

type Saved = Omit<Outfit, "id">;
const outfit = (photo: string, more: Partial<Saved> = {}): Saved => ({
  photo: { bytes: new TextEncoder().encode(photo).buffer, type: "image/jpeg" },
  occasion: "work",
  warmth: "cold",
  worn: null,
  ...more,
});
/** Outfits without ids, their bytes as text, so they compare by value. */
const plain = (outfits: Saved[]) =>
  outfits.map(({ photo, occasion, warmth, worn }) => {
    return {
      bytes: new TextDecoder().decode(photo.bytes),
      type: photo.type,
      occasion,
      warmth,
      worn,
    };
  });

/** A version 1 file built by hand, so the format can't drift unnoticed. */
const entry = { occasion: "work", warmth: "cold", worn: null, type: "image/jpeg", size: 3 };
const header = (outfits: object[], version = 1) =>
  JSON.stringify({ format: "outfit-picker", version, outfits });
const file = (changes: object, photos = "abc", version = 1) =>
  `${header([{ ...entry, ...changes }], version)}\n${photos}`;
const second = { occasion: "going-out", warmth: "warm", worn: "2026-12-01", type: "image/png" };
const good = `${header([entry, { ...second, size: 2 }])}\nabcde`;

async function phone(...saved: Saved[]) {
  const store = await openStore(new IDBFactory());
  for (const o of saved) await store.add(o);
  const changed = vi.fn();
  const page = await mount(store, undefined, undefined, changed);
  const restore = async (content: BlobPart) => {
    const chosen = new File([content], "outfits.backup");
    Object.defineProperty(page.input, "files", { configurable: true, value: [chosen] });
    page.input.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise((done) => setTimeout(done, 50));
    await vi.waitFor(() => expect(page.input.disabled).toBe(false));
  };
  const holds = async () => plain(await store.list());
  return { ...page, store, restore, holds, changed };
}

describe("outfit-backup", () => {
  it("AC-1: every outfit comes back on an empty phone, two with the same photo too", async () => {
    const saved = [
      outfit("shirt", { worn: "2026-12-01" }),
      outfit("coat"),
      outfit("coat", { occasion: "casual", warmth: "mild" }),
    ];
    saved[1]!.photo.type = "image/webp";
    const old = await openStore(new IDBFactory());
    for (const o of saved) await old.add(o);
    const backup = encodeBackup(await old.list());
    expect((await backup.text()).split("\n")[0]).not.toContain('"id"');

    const p = await phone();
    await p.restore(backup);
    await vi.waitFor(async () => expect(await p.holds()).toEqual(plain(saved)));
    expect(p.status()).toBe("Added 3 outfits.");
  });

  const refused = {
    other: "This isn't an Outfit Picker backup",
    damaged: "This backup is damaged",
    newer: "This backup needs a newer version of the app",
  };
  const restored = [
    { bytes: "abc", type: "image/jpeg", occasion: "work", warmth: "cold", worn: null },
    { bytes: "de", ...second },
  ];
  const sizes = (...all: unknown[]) => `${header(all.map((size) => ({ ...entry, size })))}\nabc`;
  it.each<[string, string, string?]>([
    ["a hand-built version 1 file", good],
    ["a photo", "\u00ff\u00d8\u00ff\u00e0 JFIF", refused.other],
    ["an empty file", "", refused.other],
    ["a backup cut short by one byte", good.slice(0, -1), refused.damaged],
    ["a backup with a byte too many", `${good}f`, refused.damaged],
    ["a backup with no newline", header([entry]), refused.damaged],
    ["a backup whose first line is cut", '{"format":"outfit-picker","ver\n', refused.damaged],
    ["a negative size", sizes(-1, 4), refused.damaged],
    ["sizes that aren't whole", sizes(1.5, 1.5), refused.damaged],
    ["a size that is text", sizes("3"), refused.damaged],
    ["an unknown occasion", file({ occasion: "party" }), refused.damaged],
    ["an unknown warmth", file({ warmth: "hot" }), refused.damaged],
    ["a bad worn day", file({ worn: "yesterday" }), refused.damaged],
    ["a type that isn't an image", file({ type: "text/html" }), refused.damaged],
    ["version 2", file({}, "abc", 2), refused.newer],
  ])(
    "AC-3: restoring %s stores all of it or nothing, and says why",
    async (_, content, message) => {
      const p = await phone();
      await p.restore(content);
      if (message) await vi.waitFor(() => expect(p.status()).toContain(message));
      else await vi.waitFor(async () => expect(await p.holds()).toHaveLength(2));
      expect(await p.holds()).toEqual(message ? [] : restored);
    },
  );

  it("AC-5: an outfit already here is skipped and keeps its tags, also the next time", async () => {
    const mine = outfit("aaaa", { worn: "2026-12-20" });
    const theirs = outfit("aaaa", { occasion: "casual" });
    const other = outfit("bbbb"); // The same length, other bytes.
    const backup = encodeBackup([theirs, other].map((o, i) => ({ ...o, id: i + 1 })));
    const p = await phone(mine);
    await p.restore(backup);
    await vi.waitFor(async () => expect(await p.holds()).toEqual(plain([mine, other])));
    expect(p.status()).toBe("Added 1 outfit. 1 was already here.");
    expect(p.changed).toHaveBeenCalledTimes(1);
    await p.restore(backup);
    expect(await p.holds()).toEqual(plain([mine, other]));
    expect(p.status()).toBe("Added 0 outfits. 2 were already here.");
    expect(p.changed).toHaveBeenCalledTimes(2); // Also when nothing was added.
  });

  it("AC-6: a restore that fills the phone stores none of it, and says so", async () => {
    const p = await phone(outfit("mine", { worn: "2026-12-20" }));
    const earlier = await p.holds();
    const real = IDBObjectStore.prototype.add;
    let adds = 0;
    const spy = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(function (
      this: InstanceType<typeof IDBObjectStore>,
      value,
    ) {
      const request = real.call(this, value);
      // As in `store.test.ts`: the second write is accepted, then the transaction aborts.
      const transaction = this.transaction as unknown as { _abort(name: string): void };
      if (++adds === 2)
        request.addEventListener("success", () => transaction._abort("QuotaExceededError"));
      return request;
    });
    const theirs = [outfit("one"), outfit("two"), outfit("three")];
    await p.restore(encodeBackup(theirs.map((o, i) => ({ ...o, id: i + 1 }))));
    spy.mockRestore();
    expect(p.status()).toContain("Your phone is out of space");
    expect(await p.holds()).toEqual(earlier);
    expect(p.changed).not.toHaveBeenCalled();
  });
});
