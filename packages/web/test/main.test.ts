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
  return { persist, suggest: area("suggest"), save: area("save") };
}

afterEach(() => {
  vi.doUnmock("../src/photo.js");
  vi.unstubAllGlobals();
});

const pause = () => new Promise((done) => setTimeout(done, 20));

describe("first-outfit", () => {
  it("AC-21: saving a photo takes away the message that nothing is saved", async () => {
    const { suggest, save } = await app();
    await tap(suggest, "Work");
    await tap(suggest, "Cold");
    await vi.waitFor(() => expect(suggest.textContent).toContain("Nothing saved for Work yet"));
    const input = save.querySelector<HTMLInputElement>("#choose-photos")!;
    Object.defineProperty(input, "files", { value: [new File(["x"], "a.png")] });
    input.dispatchEvent(new Event("change"));
    await tap(save, "Work");
    await tap(save, "Cold");
    await vi.waitFor(() => expect(save.textContent).toContain("Saved"));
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
