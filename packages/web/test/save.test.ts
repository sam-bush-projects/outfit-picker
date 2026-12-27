import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { mountSave } from "../src/save-page.js";
import { openStore, type Store } from "../src/store.js";
import { tap } from "./tap.js";

const today = () => "2027-03-08";
const readPhoto = async (f: File) => ({ bytes: await f.arrayBuffer(), type: f.type });

const unopened = (which: string) =>
  `Couldn't open ${which}. It may be damaged or a type this phone can't show.`;
const full = (which: string) => `Couldn't save ${which}. Your phone is out of space.`;
const second = "photo 2 of 3 (b.jpg)";

const nameOf = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);
const names = async (store: Store) => (await store.list()).map((o) => nameOf(o.photo.bytes));

type Faults = {
  /** Files that can't be read. */
  unreadable?: string[];
  /** The `DOMException` name `add` rejects with, once, for each of these files. */
  unstored?: Record<string, string>;
};

/** A page over a new store. Each file's bytes are its name, to tell the outfits apart. */
async function page({ unreadable = [], unstored = {} }: Faults = {}) {
  const factory = new IDBFactory();
  const store = await openStore(factory);
  const failures = new Map(Object.entries(unstored));
  const add: Store["add"] = async (outfit) => {
    const name = nameOf(outfit.photo.bytes);
    const error = failures.get(name);
    if (!failures.delete(name)) return store.add(outfit);
    throw new DOMException("add failed", error);
  };
  const read = vi.fn(async (file: File) => {
    if (unreadable.includes(file.name)) throw new Error("not a photo");
    return readPhoto(file);
  });
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  mountSave(root, { store: { ...store, add }, today, readPhoto: read });

  const input = (id: string) => root.querySelector<HTMLInputElement>(`#${id}`)!;
  const choose = (...chosen: string[]) => {
    const files = chosen.map((name) => new File([name], name, { type: "image/jpeg" }));
    const picker = input("choose-photos");
    Object.defineProperty(picker, "files", { configurable: true, value: files });
    picker.dispatchEvent(new Event("change", { bubbles: true }));
  };
  /** The text on screen, without the status line or with only it. */
  const beside = () => {
    const copy = root.cloneNode(true) as HTMLElement;
    for (const node of copy.querySelectorAll("[hidden], [role=status]")) node.remove();
    return copy.textContent;
  };
  const status = () => root.querySelector("[role=status]")!.textContent;
  const counts = (text: string) => vi.waitFor(() => expect(beside()).toContain(text));
  const says = (text: string) => vi.waitFor(() => expect(status()).toContain(text));
  const holds = (...saved: string[]) =>
    vi.waitFor(async () => expect(await names(store)).toEqual(saved));
  const asks = () => beside()!.includes("What is it for?");
  const twoTaps = async () => {
    await tap(root, "Work");
    await tap(root, "Cold");
  };
  return {
    factory,
    store,
    root,
    read,
    input,
    choose,
    beside,
    status,
    counts,
    says,
    holds,
    asks,
    twoTaps,
  };
}

describe("first-outfit", () => {
  it.each([
    ["choose-photos", null],
    ["take-photo", today()],
  ])("AC-1: a photo from %s is saved on the second tap, worn %s", async (id, worn) => {
    const store = await openStore(new IDBFactory());
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    mountSave(root, { store, today, readPhoto });
    const input = root.querySelector<HTMLInputElement>(`#${id}`)!;
    const file = new File(["shirt"], "shirt.jpg", { type: "image/jpeg" });
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    input.dispatchEvent(new Event("change", { bubbles: true }));

    await tap(root, "Work");
    expect(await store.list()).toEqual([]);
    await tap(root, "Cold");
    await vi.waitFor(async () => expect(await store.list()).toHaveLength(1));
    const [saved] = await store.list();
    expect(saved).toMatchObject({ occasion: "work", warmth: "cold", worn });
    expect(new TextDecoder().decode(saved!.photo.bytes)).toBe("shirt");
  });

  it("AC-13: three chosen photos are read, counted and saved one at a time", async () => {
    const p = await page();
    expect(p.input("choose-photos").multiple).toBe(true);
    expect(p.input("take-photo").multiple).toBe(false);
    p.choose("a.jpg", "b.jpg", "c.jpg");
    for (const [index, saved] of [
      ["a.jpg"],
      ["a.jpg", "b.jpg"],
      ["a.jpg", "b.jpg", "c.jpg"],
    ].entries()) {
      await p.counts(`${index + 1} of 3`);
      expect(p.read).toHaveBeenCalledTimes(index + 1);
      expect(p.beside()).not.toContain("For what weather?"); // The occasion comes first again.
      await p.twoTaps();
      await p.holds(...saved);
    }
    await p.says("Saved");
    expect(p.asks()).toBe(false);
  });

  it("AC-13: the first of three is kept when the page is closed after it", async () => {
    const p = await page();
    p.choose("a.jpg", "b.jpg", "c.jpg");
    await p.counts("1 of 3");
    await p.twoTaps();
    await p.counts("2 of 3");
    p.store.close();
    expect(await names(await openStore(p.factory))).toEqual(["a.jpg"]);
  });

  it("AC-13: a new choice replaces the waiting photos, also one still being read", async () => {
    const p = await page();
    let finish!: () => void;
    const slow = new Promise<void>((done) => (finish = done));
    p.read.mockImplementationOnce(async (file) => {
      await slow;
      return readPhoto(file);
    });
    p.choose("slow.jpg", "waiting.jpg");
    p.choose("new.jpg");
    await vi.waitFor(() => expect(p.asks()).toBe(true));
    finish();
    await new Promise((done) => setTimeout(done, 20));
    expect(p.beside()).not.toMatch(/\d of \d/); // One photo is not counted.
    await p.twoTaps();
    await p.holds("new.jpg");
    await p.says("Saved");
    expect(p.asks()).toBe(false);
  });

  it.each([
    ["can't be read", { unreadable: ["b.jpg"] }, unopened(second)],
    ["finds the phone full", { unstored: { "b.jpg": "QuotaExceededError" } }, full(second)],
    [
      "fails to store",
      { unstored: { "b.jpg": "UnknownError" } },
      `Couldn't save ${second}. Please try again.`,
    ],
  ])("AC-15: a second photo that %s is named, and the others save", async (_, faults, message) => {
    const p = await page(faults);
    await p.store.add({
      photo: await readPhoto(new File(["old.jpg"], "old.jpg")),
      occasion: "casual",
      warmth: "warm",
      worn: "2027-03-01",
    });
    const earlier = await p.store.list();
    p.choose("a.jpg", "b.jpg", "c.jpg");
    await p.counts("1 of 3");
    await p.twoTaps();
    await p.holds("old.jpg", "a.jpg");
    if (!("unreadable" in faults)) {
      await p.counts("2 of 3");
      await p.twoTaps();
    }
    await p.counts("3 of 3");
    await p.says(message); // Still there on the next photo.
    await p.twoTaps();
    await p.holds("old.jpg", "a.jpg", "c.jpg");
    expect((await p.store.list())[0]).toEqual(earlier[0]);
    expect(p.status()).toContain(message);
    expect(p.status()).not.toContain("Saved");

    p.choose("d.jpg"); // The next choice clears the messages.
    await vi.waitFor(() => expect(p.status()).toBe(""));
  });

  it("AC-15: a second failure in a batch does not hide the first", async () => {
    const p = await page({ unreadable: ["a.jpg"], unstored: { "b.jpg": "QuotaExceededError" } });
    p.choose("a.jpg", "b.jpg", "c.jpg");
    await p.counts("2 of 3");
    await p.twoTaps();
    await p.counts("3 of 3");
    await p.says(unopened("photo 1 of 3 (a.jpg)"));
    await p.says(full(second));
  });

  it("AC-15: a photo not stored after other photos were chosen is still named", async () => {
    const p = await page();
    let fail!: (error: Error) => void;
    vi.spyOn(p.store, "add").mockImplementationOnce(() => new Promise((_, no) => (fail = no)));
    const message = "Couldn't save an earlier photo (a.jpg). Your phone is out of space.";
    p.choose("a.jpg");
    await p.twoTaps();
    p.choose("b.jpg");
    await vi.waitFor(() => expect(p.asks()).toBe(true));
    fail(new DOMException("add failed", "QuotaExceededError"));
    await p.says(message);
    expect(p.asks()).toBe(true); // The new photo stays.
    await p.twoTaps();
    await p.holds("b.jpg");
    expect(p.status()).toContain(message);
    expect(p.status()).not.toContain("Saved");
  });

  it.each([
    ["the only photo", ["a.jpg"], "the photo"],
    ["the last of two", ["z.jpg", "a.jpg"], "photo 2 of 2 (a.jpg)"],
  ])("AC-15: %s stays when not stored, to be tapped again", async (_, chosen, which) => {
    const p = await page({ unstored: { "a.jpg": "QuotaExceededError" } });
    p.choose(...chosen);
    for (const before of chosen.slice(0, -1)) {
      await p.twoTaps();
      await p.holds(before);
    }
    await vi.waitFor(() => expect(p.asks()).toBe(true));
    await p.twoTaps();
    await p.says(full(which));
    expect(p.asks()).toBe(true);
    await tap(p.root, "Cold");
    await p.holds(...chosen);
  });

  it("AC-15: a single photo that can't be read is called the photo", async () => {
    const p = await page({ unreadable: ["a.jpg"] });
    p.choose("a.jpg");
    await p.says(unopened("the photo"));
    expect(p.asks()).toBe(false);
  });
});
