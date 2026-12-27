import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { openStore } from "../src/store.js";
import { mountSuggest } from "../src/suggest-page.js";
import { tap } from "./tap.js";

const today = () => "2027-03-08";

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
});
