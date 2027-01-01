import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { decodeBackup, encodeBackup } from "../src/backup.js";
import { mountBackup } from "../src/backup-page.js";
import { mountOutfits } from "../src/outfits-page.js";
import { openStore, type Store } from "../src/store.js";
import { mountSuggest } from "../src/suggest-page.js";
import { remembering } from "./backup-mount.js";
import { tap } from "./tap.js";

const photo = (type: string) => ({ bytes: new TextEncoder().encode(type.slice(-1)).buffer, type });
const fail = () => Promise.reject(new Error("broken"));

/** Both pages over one store: a (Work), b (Casual), then c (Work). A photo's type stands in for it. */
async function page(wrap: (store: Store) => Partial<Store> = () => ({})) {
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => `blob:${(b as Blob).type}`);
  const store = await openStore(new IDBFactory());
  for (const [type, occasion, worn] of [
    ["image/a", "work", "2026-12-01"],
    ["image/b", "casual", null],
    ["image/c", "work", null],
  ] as const) {
    await store.add({ photo: photo(type), occasion, warmth: "cold", worn });
  }
  const root = document.createElement("div");
  const other = document.createElement("div");
  document.body.replaceChildren(other, root);
  const suggest = mountSuggest(other, { store, today: () => "2026-12-29" });
  const changed = vi.fn(() => suggest.clear());
  const outfits = mountOutfits(root, { store: { ...store, ...wrap(store) }, changed });

  const shown = <T extends Element>(selector: string) =>
    [...root.querySelectorAll<T & Element>(selector)].filter((e) => !e.closest("[hidden]"));
  const photos = () => shown<HTMLImageElement>("img").map((i) => i.getAttribute("src"));
  const buttons = () => shown("button").map((b) => b.textContent);
  const marked = () => shown('[aria-pressed="true"]').map((b) => b.textContent);
  const says = (text: string) => vi.waitFor(() => expect(root.textContent).toContain(text));
  const shows = (...types: string[]) =>
    vi.waitFor(() => expect(photos()).toEqual(types.map((t) => `blob:image/${t}`)));
  /** Clicks at once, so two taps in a row both land before anything is saved. */
  const click = (label: string) =>
    shown<HTMLButtonElement>("button")
      .find((b) => b.textContent === label)!
      .click();
  const list = async (occasion = "Work") => {
    await tap(root, "See my outfits");
    await tap(root, occasion);
  };
  /** Opens a's large view: the older of the two Work outfits. */
  const open = async () => {
    await list();
    await shows("c", "a");
    shown("img")[1]!.closest("button")!.click();
    await says("Last worn 1 December 2026");
  };
  const a = async () => (await store.list())[0]!;
  const stored = (tags: object) => vi.waitFor(async () => expect(await a()).toMatchObject(tags));
  /** Puts an answer on the suggest page. */
  const suggestion = async () => {
    await tap(other, "Work");
    await tap(other, "Cold");
    await vi.waitFor(() => expect(other.querySelector("img")).not.toBeNull());
  };
  const answered = () => other.querySelector("img") !== null;
  /** Opens the first photo of the list, one that was never worn. */
  const openFirst = async () => {
    shown("img")[0]!.closest("button")!.click();
    await says("Not worn yet");
  };
  const deleteOff = () =>
    shown<HTMLButtonElement>("button").find((b) => b.textContent === "Delete")!.disabled;
  const gone = () => vi.waitFor(async () => expect(await store.get(1)).toBeUndefined());
  /** The photos the suggest page offers for Work and Cold, one after another. */
  const offered = async () => {
    await suggestion();
    const found: (string | null)[] = [];
    while (answered()) {
      found.push(other.querySelector("img")!.getAttribute("src"));
      await tap(other, "Show another");
    }
    return found;
  };
  // prettier-ignore
  return { other, openFirst, deleteOff, gone, offered, shown, root, store, outfits, changed, photos, buttons, marked, says, shows, click, list, open, a, stored, suggestion, answered };
}

/** A `setTags` that waits until the test says whether it works. */
function heldSave() {
  let finish!: (works: boolean) => void;
  const wrap = (store: Store): Partial<Store> => ({
    setTags: async (id, tags) => {
      const works = await new Promise<boolean>((resolve) => (finish = resolve));
      return works ? store.setTags(id, tags) : fail();
    },
  });
  return { wrap, finish: (works: boolean) => finish(works) };
}

describe("outfit-backup", () => {
  it("AC-10: no photos until an occasion is tapped, then that one's, newest first", async () => {
    const { root, buttons, photos, shows } = await page();
    expect(buttons()).toEqual(["See my outfits"]);
    await tap(root, "See my outfits");
    expect(buttons()).toEqual(["Work", "Casual", "Going out", "Exercise"]);
    expect(photos()).toEqual([]);
    await tap(root, "Work");
    await shows("c", "a");
    await tap(root, "Casual");
    await shows("b");
  });

  it("AC-10: says when an occasion has no outfits", async () => {
    const { list, says, photos } = await page();
    await list("Exercise");
    await says("Nothing saved for Exercise yet");
    expect(photos()).toEqual([]);
  });

  it("AC-10: a tapped photo shows large, with its day and tags, read again", async () => {
    const { open, photos, buttons, marked, says, shows, click, store } = await page();
    await open();
    expect(photos()).toEqual(["blob:image/a"]);
    expect(marked()).toEqual(["Work", "Cold"]);
    expect(buttons().filter((b) => b === "Work")).toHaveLength(1);
    click("Back");
    await shows("c", "a");
    await store.setWorn(3, "2026-12-02");
    document.querySelector<HTMLImageElement>('img[src="blob:image/c"]')!.closest("button")!.click();
    await says("Last worn 2 December 2026");
    click("Back");
    await shows("c", "a");
    await store.setWorn(3, null);
    document.querySelector<HTMLImageElement>('img[src="blob:image/c"]')!.closest("button")!.click();
    await says("Not worn yet");
  });

  it.each<[string, (store: Store) => Partial<Store>, boolean]>([
    ["list", () => ({ list: fail }), false],
    ["outfit", () => ({ get: fail }), true],
    ["outfit that is gone", () => ({ get: async () => undefined }), true],
  ])("AC-10: says so for an unreadable %s", async (_, wrap, tapsPhoto) => {
    const { root, list, shows, says } = await page(wrap);
    await list();
    if (tapsPhoto) {
      await shows("c", "a");
      root.querySelector("img")!.closest("button")!.click();
    }
    await says("Couldn't open your outfits");
  });

  it.each(["list", "get"] as const)("AC-10: reset() drops a late %s", async (read) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const reading = vi.fn();
    const { root, outfits, list, shows, buttons, photos } = await page((store) => ({
      [read]: async (id: number) => {
        reading();
        await held;
        return read === "list" ? store.list() : store.get(id);
      },
    }));
    await list();
    if (read === "get") {
      await shows("c", "a");
      root.querySelector("img")!.closest("button")!.click();
    }
    await vi.waitFor(() => expect(reading).toHaveBeenCalled());
    outfits.reset();
    release();
    await new Promise((done) => setTimeout(done, 20));
    expect(buttons()).toEqual(["See my outfits"]);
    expect(photos()).toEqual([]);
  });

  it("AC-10: reset() closes the list and releases its photos", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const { outfits, list, shows, buttons, photos } = await page();
    await list();
    await shows("c", "a");
    outfits.reset();
    expect(buttons()).toEqual(["See my outfits"]);
    expect(photos()).toEqual([]);
    expect(revoke.mock.calls.flat()).toEqual(
      expect.arrayContaining(["blob:image/a", "blob:image/c"]),
    );
  });

  it.each([
    ["Mild", { occasion: "work", warmth: "mild" }],
    ["Casual", { occasion: "casual", warmth: "cold" }],
  ])("AC-11: %s saves at once and clears the suggestion", async (label, tags) => {
    const { open, click, stored, a, marked, suggestion, answered } = await page();
    await suggestion();
    await open();
    click(label);
    await stored({ ...tags, worn: "2026-12-01", photo: { type: "image/a" } });
    expect((await a()).photo.bytes.byteLength).toBe(1);
    await vi.waitFor(() => expect(answered()).toBe(false));
    expect(marked()).toContain(label);
  });

  it("AC-11: Back reads the list again, without an outfit that moved", async () => {
    const { open, click, stored, shows } = await page();
    await open();
    click("Casual");
    await stored({ occasion: "casual" });
    click("Back");
    await shows("c");
  });

  it("AC-11: a tap on the marked tag writes nothing", async () => {
    const setTags = vi.fn(fail);
    const { open, click } = await page(() => ({ setTags }));
    await open();
    click("Work");
    click("Cold");
    expect(setTags).not.toHaveBeenCalled();
  });

  it("AC-11: a failed save shows the last saved tag, and keeps the suggestion", async () => {
    let broken = false;
    const { open, click, stored, says, marked, root, suggestion, answered } = await page(
      (store) => ({ setTags: (id, tags) => (broken ? fail() : store.setTags(id, tags)) }),
    );
    await open();
    click("Mild");
    await stored({ warmth: "mild" });
    await suggestion();
    broken = true;
    click("Warm");
    await says("Couldn't save");
    expect(marked()).toEqual(["Work", "Mild"]);
    expect(answered()).toBe(true);
    await stored({ warmth: "mild" });
    broken = false;
    click("Casual"); // The next tap clears the message; the other row is saved apart.
    expect(root.textContent).not.toContain("Couldn't save");
    await stored({ occasion: "casual", warmth: "mild" });
  });

  it.each([
    ["Mild", "Warm", "warm"],
    ["Mild", "Cold", "cold"],
  ])("AC-11: of quick taps on %s then %s, the last wins", async (first, last, warmth) => {
    const { open, click, a, marked, changed } = await page();
    await open();
    click(first);
    click(last);
    await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(2));
    expect((await a()).warmth).toBe(warmth);
    expect(marked()).toEqual(["Work", last]);
  });

  it.each([true, false])("AC-11: a save that ends after Back, working: %s", async (works) => {
    const save = heldSave();
    const { open, click, says, shows, changed } = await page(save.wrap);
    await open();
    click("Mild");
    click("Back");
    await shows("c", "a");
    save.finish(works);
    if (!works) await says("Couldn't save");
    else await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  });

  it("AC-12: Delete takes it from the list, suggestions and next backup; Undo brings it back", async () => {
    const { open, click, gone, shows, says, shown, buttons, store, offered, changed } =
      await page();
    const before = await store.get(1);
    const backedUp = async () =>
      (await decodeBackup(encodeBackup(await store.list()))).map((o) => o.photo.type);
    await open();
    expect(buttons().at(-1)).toBe("Delete");
    click("Delete");
    await gone();
    await shows("c");
    await says("Deleted");
    const undo = shown("button").find((b) => b.textContent === "Undo")!;
    expect(undo.compareDocumentPosition(shown("img")[0]!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await backedUp()).toEqual(["image/b", "image/c"]);
    expect(await offered()).toEqual(["blob:image/c"]);
    click("Undo");
    click("Undo"); // A double tap stores it once.
    await shows("c", "a");
    expect(await store.get(1)).toStrictEqual(before); // The same id, photo, tags and worn day.
    expect(await backedUp()).toEqual(["image/a", "image/b", "image/c"]);
    expect(buttons()).not.toContain("Undo");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("AC-12: only the last delete can be undone, and reset() drops the Undo", async () => {
    const { open, openFirst, click, shows, says, buttons, outfits, list, store } = await page();
    await open();
    click("Delete");
    await shows("c");
    await openFirst();
    click("Delete");
    await says("Nothing saved for Work yet");
    click("Undo");
    await shows("c");
    expect((await store.list()).map((o) => o.id)).toEqual([2, 3]);
    await openFirst();
    click("Delete");
    await says("Deleted");
    outfits.reset();
    await list();
    expect(buttons()).not.toContain("Undo");
  });

  it("AC-12: an outfit opened while another is deleted stays open, also after Undo", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const { open, openFirst, deleteOff, click, shows, says, buttons, photos, store } = await page(
      (store) => ({ remove: async (id) => (await held, store.remove(id)) }),
    );
    await open();
    click("Delete");
    expect(deleteOff()).toBe(true);
    click("Back");
    await shows("c", "a");
    await openFirst();
    release();
    await says("Deleted");
    click("Undo"); // The Undo outlasted these taps.
    await vi.waitFor(() => expect(buttons()).not.toContain("Undo"));
    expect(photos()).toEqual(["blob:image/c"]);
    expect(await store.list()).toHaveLength(3);
  });

  it("AC-13: a failed delete or Undo says so, keeps what it had and can be tried again", async () => {
    let broken = true;
    const { open, deleteOff, click, says, shows, photos, store, changed } = await page((store) => ({
      remove: (id) => (broken ? fail() : store.remove(id)),
      addAll: (saved) => (broken ? fail() : store.addAll(saved)),
    }));
    await open();
    click("Delete");
    await says("Couldn't delete");
    expect(deleteOff()).toBe(false);
    expect(photos()).toEqual(["blob:image/a"]);
    expect(await store.list()).toHaveLength(3);
    expect(changed).not.toHaveBeenCalled();
    broken = false;
    click("Delete");
    await shows("c");
    broken = true;
    click("Undo");
    await says("Couldn't undo");
    expect(changed).toHaveBeenCalledTimes(1);
    broken = false;
    click("Undo");
    await shows("c", "a");
  });

  /** Deletes a, then restores a backup that holds it, wired as in `main.ts`. Waits at its write. */
  async function restoring() {
    const p = await page();
    const backup = encodeBackup(await p.store.list());
    await p.open();
    p.click("Delete");
    await p.says("Deleted");
    let end!: (works: boolean) => void;
    const ended = new Promise<boolean>((resolve) => (end = resolve));
    const addAll = vi.fn<Store["addAll"]>(async (saved) =>
      (await ended) ? p.store.addAll(saved) : fail(),
    );
    const area = document.createElement("div");
    mountBackup(area, {
      store: { ...p.store, addAll },
      today: () => "2026-12-29",
      memory: () => remembering().storage,
      changed: p.outfits.reset,
      restoring: p.outfits.holdUndo,
    });
    const input = area.querySelector("input")!;
    Object.defineProperty(input, "files", { value: [new File([backup], "outfits.backup")] });
    input.dispatchEvent(new Event("change"));
    const undo = () => p.shown<HTMLButtonElement>("button").find((b) => b.textContent === "Undo")!;
    expect(undo().disabled).toBe(true); // At once, before the file is read.
    await vi.waitFor(() => expect(addAll).toHaveBeenCalled());
    return { ...p, undo, end };
  }

  it("AC-15: Undo is off while a restore runs, so the outfit is stored once", async () => {
    const { store, undo, end, buttons } = await restoring();
    undo().click();
    await new Promise((done) => setTimeout(done, 20)); // Time for an Undo to store it.
    end(true);
    await vi.waitFor(() => expect(buttons()).not.toContain("Undo"));
    const types = (await store.list()).map((o) => o.photo.type);
    expect(types.sort()).toEqual(["image/a", "image/b", "image/c"]);
  });

  it("AC-15: Undo works again after a restore that failed", async () => {
    const { store, undo, end } = await restoring();
    end(false);
    await vi.waitFor(() => expect(undo().disabled).toBe(false));
    undo().click();
    await vi.waitFor(async () => expect(await store.list()).toHaveLength(3));
  });

  it("AC-15: a delete or a failed Undo during a restore leaves the Undo off", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const { open, click, says, shown, outfits } = await page(() => ({
      addAll: async () => (await held, fail()),
    }));
    const off = () =>
      shown<HTMLButtonElement>("button").find((b) => b.textContent === "Undo")!.disabled;
    await open();
    outfits.holdUndo(true);
    click("Delete");
    await says("Deleted");
    expect(off()).toBe(true);
    outfits.holdUndo(false);
    expect(off()).toBe(false);
    click("Undo");
    outfits.holdUndo(true);
    outfits.holdUndo(false);
    expect(off()).toBe(true); // Still being undone.
    outfits.holdUndo(true);
    release();
    await says("Couldn't undo");
    expect(off()).toBe(true);
    outfits.holdUndo(false);
    expect(off()).toBe(false);
  });

  it("AC-13: deleting the outfit that is suggested clears the suggestion", async () => {
    const { open, click, suggestion, answered, other } = await page();
    await suggestion();
    await tap(other, "Show another");
    expect(other.querySelector("img")!.getAttribute("src")).toBe("blob:image/a");
    await open();
    click("Delete");
    await vi.waitFor(() => expect(answered()).toBe(false));
  });
});
