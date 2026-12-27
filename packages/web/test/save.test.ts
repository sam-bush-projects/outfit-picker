import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { mountSave } from "../src/save-page.js";
import { openStore } from "../src/store.js";
import { tap } from "./tap.js";

const today = () => "2027-03-08";
const readPhoto = async (f: File) => ({ bytes: await f.arrayBuffer(), type: f.type });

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
});
