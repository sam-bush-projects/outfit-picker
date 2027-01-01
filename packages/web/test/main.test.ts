import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { tap } from "./tap.js";

/** The whole app, started by `main.ts`. Every photo can be read. */
async function app({ opened = "browser", asked = "" } = {}) {
  vi.resetModules();
  const bytes = new ArrayBuffer(1);
  vi.doMock("../src/photo.js", () => ({ readPhoto: async () => ({ bytes, type: "image/a" }) }));
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === `(display-mode: ${opened})`,
  }));
  const persist = vi.fn(async () => false);
  vi.stubGlobal("navigator", { storage: { persist } });
  localStorage.clear();
  if (asked) localStorage.setItem("asked-to-protect", asked);
  const areas = ["suggest", "save", "backup"];
  document.body.innerHTML = areas.map((id) => `<section id="${id}"></section>`).join("");
  await import("../src/main.js");
  const area = (id: string) => document.querySelector<HTMLElement>(`#${id}`)!;
  const save = area("save");
  /** Saves one outfit for Work and Cold. */
  const choosePhoto = async () => {
    choose(save.querySelector("#choose-photos")!, new File(["x"], "a.png"));
    await tap(save, "Work");
    await tap(save, "Cold");
    await vi.waitFor(() => expect(save.textContent).toContain("Saved"));
  };
  return { persist, suggest: area("suggest"), save, backup: area("backup"), choosePhoto };
}

function choose(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", { value: [file] });
  input.dispatchEvent(new Event("change"));
}

afterEach(() => {
  vi.doUnmock("../src/photo.js");
  vi.unstubAllGlobals();
});

const pause = () => new Promise((done) => setTimeout(done, 20));

describe("first-outfit", () => {
  it("AC-21: saving a photo takes away the message that nothing is saved", async () => {
    const { suggest, choosePhoto, save } = await app();
    await tap(suggest, "Work");
    await tap(suggest, "Cold");
    await vi.waitFor(() => expect(suggest.textContent).toContain("Nothing saved for Work yet"));
    await choosePhoto();
    expect(save.textContent).toContain("Saved");
    expect(suggest.textContent).not.toContain("Nothing saved");
  });

  it.each([
    ["standalone", 1],
    ["browser", 0],
  ])("AC-22: opened as %s after it was asked before, it asks %i times", async (opened, times) => {
    const { persist } = await app({ opened, asked: "yes" });
    await pause();
    expect(persist).toHaveBeenCalledTimes(times);
  });
});

describe("outfit-backup", () => {
  it("AC-15: a restore turns the Undo off until it has failed", async () => {
    const { backup, choosePhoto } = await app();
    await choosePhoto();
    await tap(backup, "See my outfits");
    await tap(backup, "Work");
    await vi.waitFor(() => backup.querySelector("img")!.closest("button")!.click());
    await tap(backup, "Delete");
    await vi.waitFor(() => expect(backup.textContent).toContain("Deleted"));
    const undo = [...backup.querySelectorAll("button")].find((b) => b.textContent === "Undo")!;
    choose(backup.querySelector("input")!, new File(["not a backup"], "a.txt"));
    expect(undo.disabled).toBe(true);
    await vi.waitFor(() => expect(undo.disabled).toBe(false));
  });
});
