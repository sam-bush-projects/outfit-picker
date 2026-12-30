import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import type { Warmth } from "../src/pick.js";
import { openStore, type Store } from "../src/store.js";
import { mountSuggest } from "../src/suggest-page.js";
import { tap } from "./tap.js";

const today = () => "2027-03-08";

type Saved = [type: string, warmth: Warmth, worn?: string];

/** A page over a store of work outfits. Each photo's type stands in for its picture. */
async function page(saved: Saved[], wrap: (store: Store) => Store = (store) => store) {
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => `blob:${(b as Blob).type}`);
  const store = await openStore(new IDBFactory());
  for (const [type, warmth, worn = null] of saved) {
    const photo = { bytes: new ArrayBuffer(1), type };
    await store.add({ photo, occasion: "work", warmth, worn });
  }
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const addPhoto = vi.fn();
  const suggest = mountSuggest(root, { store: wrap(store), today, addPhoto });
  const src = () => root.querySelector("img")?.getAttribute("src");
  const shows = (type: string) => vi.waitFor(() => expect(src()).toBe(`blob:${type}`));
  const says = (text: string) => vi.waitFor(() => expect(root.textContent).toContain(text));
  const buttons = () => [...root.querySelectorAll("button")].map((b) => b.textContent);
  return { root, suggest, addPhoto, src, shows, says, buttons };
}

/** Holds back store calls until the test releases them, in the order it likes. */
function holder() {
  const held: (() => Promise<void>)[] = [];
  const hold = <T>(work: () => Promise<T>) =>
    new Promise<T>((resolve) => {
      held.push(async () => {
        resolve(await work());
        await new Promise((done) => setTimeout(done)); // Lets the page react.
      });
    });
  const release = (index = 0) => held.splice(index, 1)[0]!();
  return { held, hold, release };
}

describe("first-outfit", () => {
  it("AC-4: Show another changes no date, Wear it records today, Undo puts it back", async () => {
    // Each photo's type stands in for its picture, so the shown image can be told apart.
    vi.spyOn(URL, "createObjectURL").mockImplementation((b) => `blob:${(b as Blob).type}`);
    const store = await openStore(new IDBFactory());
    for (const [type, worn] of [
      ["image/a", null],
      ["image/b", "2027-02-01"],
    ] as const) {
      const photo = { bytes: new ArrayBuffer(1), type };
      await store.add({ photo, occasion: "work", warmth: "cold", worn });
    }
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const worn = async () => (await store.list()).map((o) => o.worn);
    const shows = (type: string) =>
      vi.waitFor(() => expect(root.querySelector("img")?.getAttribute("src")).toBe(`blob:${type}`));
    const wearAndUndo = async (after: (string | null)[]) => {
      await tap(root, "Wear it");
      await vi.waitFor(async () => expect(await worn()).toEqual(after));
      await vi.waitFor(() => expect(root.textContent).toContain("Enjoy your day"));
      await tap(root, "Undo");
      await vi.waitFor(async () => expect(await worn()).toEqual([null, "2027-02-01"]));
    };
    const ask = async () => {
      mountSuggest(root, { store, today });
      await tap(root, "Work");
      await tap(root, "Cold");
      await shows("image/a");
    };

    await ask();
    await tap(root, "Show another");
    await shows("image/b");
    expect(await worn()).toEqual([null, "2027-02-01"]);
    await wearAndUndo([null, today()]);

    root.replaceChildren();
    await ask();
    await wearAndUndo([today(), "2027-02-01"]);
  });

  it.each([
    ["Wear it", "Warm"],
    ["Wear it", "Casual"],
    ["Undo", "Casual"],
  ])("AC-4: a late %s never replaces the answer to a later tap on %s", async (action, later) => {
    const { held, hold, release } = holder();
    const { root, src, shows } = await page(
      [
        ["image/a", "cold"],
        ["image/c", "warm"],
      ],
      (store) => ({ ...store, setWorn: (id, worn) => hold(() => store.setWorn(id, worn)) }),
    );
    await tap(root, "Work");
    await tap(root, "Cold");
    await shows("image/a");
    await tap(root, "Wear it");
    if (action === "Undo") {
      await release();
      await tap(root, "Undo");
    }
    await tap(root, later);
    if (later === "Warm") await shows("image/c");
    const answer = [root.textContent, src()];
    expect(held).toHaveLength(1);
    await release();
    expect([root.textContent, src()]).toEqual(answer);
  });

  it("AC-4: Show another waits while Wear it saves", async () => {
    const { hold } = holder();
    const { root, shows } = await page([["image/a", "cold"]], (store) => ({
      ...store,
      setWorn: (id, worn) => hold(() => store.setWorn(id, worn)),
    }));
    await tap(root, "Work");
    await tap(root, "Cold");
    await shows("image/a");
    await tap(root, "Wear it");
    const another = [...root.querySelectorAll("button")].find(
      (b) => b.textContent === "Show another",
    );
    expect(another?.disabled).toBe(true);
  });

  it("AC-4: of two quick warmth taps, the last one wins", async () => {
    const { held, hold, release } = holder();
    const { root, src, shows } = await page(
      [
        ["image/a", "cold"],
        ["image/c", "warm"],
      ],
      (store) => ({ ...store, list: () => hold(() => store.list()) }),
    );
    await tap(root, "Work");
    await tap(root, "Cold");
    await tap(root, "Warm");
    expect(held).toHaveLength(2);
    await release(1);
    await shows("image/c");
    await release();
    expect(src()).toBe("blob:image/c");
  });

  it.each([
    ["Nothing saved for Casual yet", "Casual"],
    ["Nothing for Work and Cold yet", "Work"],
  ])("AC-8: says “%s” and offers both ways to add a photo", async (text, occasion) => {
    // The one outfit is for work, two warmth steps from cold.
    const { root, addPhoto, says } = await page([["image/c", "warm"]]);
    await tap(root, occasion);
    await tap(root, "Cold");
    await says(text);
    await tap(root, "Take a photo");
    expect(addPhoto).toHaveBeenLastCalledWith("take-photo");
    await tap(root, "Choose photos");
    expect(addPhoto).toHaveBeenLastCalledWith("choose-photos");
  });

  it("AC-8: after the last suggestion, says so, and Start again shows the first", async () => {
    const { root, src, shows, says, buttons } = await page([
      ["image/a", "cold", today()],
      ["image/b", "mild"],
    ]);
    await tap(root, "Work");
    await tap(root, "Cold");
    await shows("image/b");
    await says("No Cold outfit is free today. This one is for Mild.");
    await tap(root, "Show another");
    await shows("image/a");
    await says("You wore this today");
    await tap(root, "Show another");
    await says("That's all of them");
    expect(src()).toBeUndefined();
    expect(buttons()).not.toContain("Wear it");
    expect(buttons()).not.toContain("Show another");
    await tap(root, "Start again");
    await shows("image/b");
  });
});

describe("outfit-backup", () => {
  it.each(["shown", "still on its way"])(
    "AC-5: clear() after a restore drops an answer %s, and keeps the occasion",
    async (answer) => {
      const { held, hold, release } = holder();
      const late = answer !== "shown";
      const { root, suggest, src, shows, buttons } = await page([["image/a", "cold"]], (store) =>
        late ? { ...store, list: () => hold(() => store.list()) } : store,
      );
      await tap(root, "Work");
      await tap(root, "Cold");
      if (late) expect(held).toHaveLength(1);
      else await shows("image/a");
      suggest.clear();
      if (late) await release();
      expect(src()).toBeUndefined();
      expect(buttons()).not.toContain("Wear it");
      const marked = [...root.querySelectorAll('[aria-pressed="true"]')];
      expect(marked.map((b) => b.textContent)).toEqual(["Work"]);
    },
  );
});
