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
    const ids = vi.fn(store.ids).mockRejectedValueOnce(new Error("unreadable"));
    const p = await mount({ ...store, ids }); // Its first `refresh()` must not reject.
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
    const ids = () => (broken ? Promise.reject(new Error("unreadable")) : store.ids());
    const file = screen();
    file.close.mockImplementation(async () => void (broken = true));
    const addAll: typeof store.addAll = async (outfits) => {
      broken = true;
      return store.addAll(outfits);
    };
    const p = await mount({ ...store, ids, addAll }, file.open);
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

  it("AC-16: opening the area reads no photo, also with a reminder to show", async () => {
    const store = await phone(5);
    const list = vi.fn(store.list);
    const p = await mount({ ...store, list });
    expect(p.save.disabled).toBe(false);
    expect(p.root.textContent).toContain("5 outfits aren't in a backup");
    expect(list).not.toHaveBeenCalled();
  });

  const REMINDER = "5 outfits aren't in a backup";

  /** What can be read on the page: hidden parts left out. */
  function shown(root: HTMLElement) {
    const copy = root.cloneNode(true) as HTMLElement;
    copy.querySelectorAll("[hidden]").forEach((e) => e.remove());
    return copy.textContent;
  }

  const noReminder = (root: HTMLElement) =>
    expect(shown(root)).not.toMatch(/(aren't|isn't) in a backup/);

  type Page = Awaited<ReturnType<typeof mount>>;

  /** Waits until the page is done with a backup or a restore. */
  async function settled(p: Page, message: string) {
    await vi.waitFor(() => expect(p.status()).toBe(message));
    await vi.waitFor(() => expect(p.input.disabled).toBe(false));
    await pause();
  }

  async function backUp(p: Page, count: number) {
    p.save.click();
    await settled(p, `Backed up ${count} outfits`);
  }

  /** Restores a backup of `count` outfits whose photos the phone doesn't have. */
  async function restore(p: Page, count: number) {
    const saved = Array.from({ length: count }, (_, i) => {
      const photo = { bytes: new Uint8Array([i + 1]).buffer, type: "image/jpeg" };
      return { ...outfit, photo, id: i + 1 };
    });
    const file = new File([encodeBackup(saved)], "outfits.backup");
    Object.defineProperty(p.input, "files", { configurable: true, value: [file] });
    p.input.dispatchEvent(new Event("change"));
    await settled(p, `Added ${count} ${count === 1 ? "outfit" : "outfits"}.`);
  }

  function quickScreen() {
    const file = screen();
    file.finish();
    return file.open;
  }

  const remembered = (kept: Map<string, string>) => {
    const { day, ids } = JSON.parse(kept.get("last-backup")!);
    return { day, ids: (ids as number[]).sort((a, b) => a - b) };
  };

  function holding(text: string) {
    const memory = remembering();
    memory.storage.setItem("last-backup", text);
    return memory;
  }

  it.each([
    ["the start", 0],
    ["the last backup", 3],
  ])("AC-8: the fifth outfit saved since %s brings the reminder", async (_, earlier) => {
    const store = await phone(earlier);
    const ids = (await store.list()).map((o) => o.id);
    const memory = earlier ? holding(JSON.stringify({ day: "2026-12-01", ids })) : remembering();
    const p = await mount(store, screen().open, memory);
    for (let i = 0; i < 4; i++) await store.add(outfit);
    await p.page.refresh();
    noReminder(p.root);

    await store.add(outfit);
    await p.page.refresh();
    expect(shown(p.root)).toContain(REMINDER);
    const lines = [...p.root.querySelectorAll("*")].filter((e) => e.textContent === REMINDER);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0]!.compareDocumentPosition(p.save)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const buttons = [...p.root.querySelectorAll("button")];
    expect(buttons.filter((b) => b.textContent === "Save a backup")).toEqual([p.save]);
  });

  it("AC-8: saving a backup removes the reminder, also when the page is opened again", async () => {
    const store = await phone(5);
    const memory = remembering();
    const p = await mount(store, quickScreen(), memory);
    expect(shown(p.root)).toContain(REMINDER);
    await backUp(p, 5);
    noReminder(p.root);
    noReminder((await mount(store, screen().open, memory)).root);
  });

  it.each([
    ["no backup yet", null, 5, [6]],
    ["an earlier backup", "2026-12-01", 6, [1, 7]],
  ])(
    "AC-8: after a restore with %s, unsaved outfits still count and the day stays",
    async (_, day, onPhone, ids) => {
      const memory = day ? holding(JSON.stringify({ day, ids: [1] })) : remembering();
      const p = await mount(await phone(onPhone), screen().open, memory);
      await restore(p, 1);
      expect(shown(p.root)).toContain(REMINDER);
      expect(remembered(p.kept)).toEqual({ day, ids });
    },
  );

  it("AC-9: restoring 20 outfits on an empty phone brings no reminder", async () => {
    const store = await phone(0);
    const memory = remembering();
    const p = await mount(store, screen().open, memory);
    await restore(p, 20);
    noReminder(p.root);
    expect(remembered(p.kept)).toEqual({
      day: null,
      ids: Array.from({ length: 20 }, (_, i) => i + 1),
    });
    noReminder((await mount(store, screen().open, memory)).root);
  });

  const blocked = () => {
    throw new DOMException("no", "SecurityError");
  };
  const unusable = [
    [
      "can't be opened",
      () => ({
        ...remembering(),
        get storage(): never {
          return blocked();
        },
      }),
    ],
    [
      "can't be written",
      () => {
        const memory = remembering();
        memory.storage.setItem = blocked;
        return memory;
      },
    ],
  ] as const;

  it.each(unusable)(
    "AC-9: when storage %s, a backup still works and removes the reminder",
    async (_, broken) => {
      const p = await mount(await phone(5), quickScreen(), broken());
      expect(shown(p.root)).toContain(REMINDER);
      await backUp(p, 5);
      noReminder(p.root);
      await p.page.refresh();
      noReminder(p.root);
    },
  );

  it.each(unusable)(
    "AC-9: when storage %s, a restore still works and brings no reminder",
    async (_, broken) => {
      const p = await mount(await phone(0), screen().open, broken());
      await restore(p, 5);
      noReminder(p.root);
      await p.page.refresh();
      noReminder(p.root);
    },
  );

  it.each([
    "not JSON",
    "null",
    "[1,2,3,4,5]",
    '{"day":"2026-12-01"}',
    '{"day":null,"ids":"1,2,3,4,5"}',
  ])("AC-9: remembered text %s counts as nothing backed up", async (text) => {
    const p = await mount(await phone(5), quickScreen(), holding(text));
    expect(shown(p.root)).toContain(REMINDER);
    await restore(p, 1);
    expect(shown(p.root)).toContain(REMINDER);
    expect(remembered(p.kept).ids).toEqual([6]);
    await backUp(p, 6);
    noReminder(p.root);
  });
});
