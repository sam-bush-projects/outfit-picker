import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { decodeBackup, encodeBackup } from "../src/backup.js";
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

afterEach(() => void vi.restoreAllMocks());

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

  /** Stands in for the browser's download: the file behind each link that is clicked. */
  function downloads() {
    const files: Blob[] = [];
    const got: { name: string; file: Blob }[] = [];
    const url = vi.spyOn(URL, "createObjectURL").mockImplementation((file) => {
      return `blob:${files.push(file as Blob) - 1}`;
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const file = files[Number(this.href.split(":")[1])]!;
      got.push({ name: this.download, file });
    });
    return { got, url };
  }

  it("AC-7: with no save screen the file is downloaded, to be copied off the phone", async () => {
    const { got } = downloads();
    const p = await mount(await phone(2));
    p.save.click();
    await vi.waitFor(() =>
      expect(p.status()).toBe("Backed up 2 outfits to Downloads. Copy the file off this phone."),
    );
    expect(got.map((d) => d.name)).toEqual(["outfits-2026-12-29.backup"]);
    expect(await decodeBackup(got[0]!.file)).toHaveLength(2);
    expect(JSON.parse(p.kept.get("last-backup")!)).toEqual({ day: "2026-12-29", ids: [1, 2] });
    expect(p.root.textContent).toContain("29 December 2026");
  });

  it.each(["write", "close", "download"] as const)(
    "AC-7: a failure at %s says so, and the earlier backup day stays",
    async (step) => {
      const file = screen();
      const fail = () => {
        throw new DOMException("no", "QuotaExceededError");
      };
      if (step === "download") downloads().url.mockImplementation(fail);
      else (file[step] as Mock).mockImplementation(async () => fail());
      const memory = remembering();
      const earlier = JSON.stringify({ day: "2026-12-01", ids: [1] });
      memory.storage.setItem("last-backup", earlier);
      const open = step === "download" ? undefined : file.open;
      const p = await mount(await phone(2), open, memory);
      p.save.click();
      await vi.waitFor(() => expect(p.status()).toBe("Couldn't save the backup"));
      expect(p.kept.get("last-backup")).toBe(earlier);
      expect(p.root.textContent).toContain("1 December 2026");
    },
  );

  it("AC-7: outfits that can't be read are reported, until they can be", async () => {
    const store = await phone(1);
    const list = vi.fn(store.list).mockRejectedValueOnce(new Error("unreadable"));
    const p = await mount({ ...store, list }); // Its first `refresh()` must not reject.
    expect(p.status()).toBe("Couldn't open your outfits");
    await p.page.refresh();
    expect([p.status(), p.save.disabled]).toEqual(["", false]);
  });

  it.each([
    ["backup", "Backed up 2 outfits"],
    ["restore", "Added 0 outfits."],
  ])("AC-7: an unreadable list never replaces the message of a %s", async (action, message) => {
    const store = await phone(2);
    let broken = false;
    const list = () => (broken ? Promise.reject(new Error("unreadable")) : store.list());
    const file = screen();
    file.close.mockImplementation(async () => void (broken = true));
    const addAll: typeof store.addAll = async (outfits) => {
      broken = true;
      return store.addAll(outfits);
    };
    const p = await mount({ ...store, list, addAll }, file.open);
    if (action === "backup") p.save.click();
    else {
      const empty = new File([encodeBackup([])], "outfits.backup");
      Object.defineProperty(p.input, "files", { value: [empty] });
      p.input.dispatchEvent(new Event("change"));
    }
    await vi.waitFor(() => expect(broken).toBe(true));
    await pause();
    await p.page.refresh();
    expect(p.status()).toBe(message);
  });
});
