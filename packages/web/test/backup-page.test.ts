import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi, type Mock } from "vitest";
import { decodeBackup } from "../src/backup.js";
import { openStore } from "../src/store.js";
import { mount, remembering } from "./backup-mount.js";

const outfit = {
  photo: { bytes: new ArrayBuffer(1), type: "image/jpeg" },
  occasion: "work",
  warmth: "cold",
  worn: null,
} as const;

async function phone(count: number) {
  const store = await openStore(new IDBFactory());
  for (let i = 0; i < count; i++) await store.add(outfit);
  return store;
}

/** A save screen whose file closes only when the test says so. */
function screen() {
  const written: BlobPart[] = [];
  let finish!: () => void;
  const closed = new Promise<void>((done) => (finish = done));
  const write = vi.fn(async (part: BlobPart) => void written.push(part));
  const close = vi.fn(() => closed);
  const open = vi.fn<(name: string) => Promise<Pick<FileSystemFileHandle, "createWritable">>>(
    async () => ({
      createWritable: async () => ({ write, close }) as unknown as FileSystemWritableFileStream,
    }),
  );
  return { open, write, close, finish, written };
}

const pause = () => new Promise((done) => setTimeout(done, 20));

describe("outfit-backup", () => {
  it("AC-2: the save screen gets the dated name, and success waits for the close", async () => {
    const file = screen();
    const memory = remembering();
    const store = await phone(2);
    const p = await mount(store, file.open, memory);
    expect(p.root.textContent).toMatch(/not encrypted/i);
    p.save.click();
    expect(file.open).toHaveBeenCalledWith("outfits-2026-12-29.backup"); // Still in the tap.

    await vi.waitFor(() => expect(file.close).toHaveBeenCalled());
    await pause();
    expect([p.save.disabled, p.input.disabled]).toEqual([true, true]);
    expect(p.root.textContent).not.toContain("Backed up 2 outfits");
    expect(p.kept.size).toBe(0);

    file.finish();
    await vi.waitFor(() => expect(p.status()).toContain("Backed up 2 outfits"));
    await vi.waitFor(() => expect([p.save.disabled, p.input.disabled]).toEqual([false, false]));
    expect(JSON.parse(p.kept.get("last-backup")!)).toEqual({ day: "2026-12-29", ids: [1, 2] });
    expect(await decodeBackup(new Blob(file.written))).toHaveLength(2);
    expect(p.root.textContent).toContain("29 December 2026");
    const again = await mount(store, file.open, memory);
    expect(again.root.textContent).toContain("29 December 2026");
  });

  // A failed write gets the same error name as a dismissal, but the file is not saved.
  it.each(["open", "write", "close"] as const)(
    "AC-2: a save screen dismissed or failing at %s never says it was backed up",
    async (step) => {
      const file = screen();
      (file[step] as Mock).mockImplementation(() =>
        Promise.reject(new DOMException("no", "AbortError")),
      );
      const p = await mount(await phone(2), file.open);
      p.save.click();
      await vi.waitFor(() => expect(file[step]).toHaveBeenCalled());
      await pause();
      expect([p.save.disabled, p.input.disabled]).toEqual([false, false]);
      if (step === "open") expect(p.status()).toBe("");
      expect(p.root.textContent).not.toContain("Backed up");
      expect(p.root.textContent).not.toContain("29 December 2026");
      expect(p.kept.size).toBe(0);
    },
  );

  it("AC-2: with no outfits the button is disabled, until one is saved", async () => {
    const store = await phone(0);
    const p = await mount(store, screen().open);
    expect(p.save.disabled).toBe(true);
    expect(p.input.disabled).toBe(false);
    await store.add(outfit);
    await p.page.refresh();
    expect(p.save.disabled).toBe(false);
  });
});
