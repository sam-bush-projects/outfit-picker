import { BackupError, decodeBackup, encodeBackup, isDay, missing } from "./backup.js";
import { button, el } from "./dom.js";
import { showDay } from "./pick.js";
import { outOfSpace, type Store } from "./store.js";

const LAST = "last-backup";
const UNREADABLE = "Couldn't open your outfits";

type Deps = {
  store: Store;
  today: () => string;
  /** The phone's save screen. Some browsers have none. */
  saveScreen?: (name: string) => Promise<Pick<FileSystemFileHandle, "createWritable">>;
  memory: () => Pick<Storage, "getItem" | "setItem">;
  /** Called after a restore, which changes what can be suggested. */
  changed: () => void;
};

const counted = (n: number) => `${n} ${n === 1 ? "outfit" : "outfits"}`;

function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  el("a", { href: url, download: name }).click();
  // Not at once: a large download could be cut off.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function mountBackup(
  root: HTMLElement,
  { store, today, saveScreen, memory, changed }: Deps,
) {
  let count = 0;
  let busy = false;
  const status = el("p", { role: "status" });
  const last = el("p");
  const save = button("Save a backup", () => void backUp());
  const input = el("input", { type: "file" }); // No `accept`: it may grey out `.backup` files.

  const enable = () => {
    save.disabled = busy || !count;
    input.disabled = busy;
  };
  const showLast = (day: unknown) => {
    last.textContent = isDay(day) ? `Last backup: ${showDay(day)}` : "";
  };
  /** Never rejects, and never replaces another message that is shown. */
  async function refresh() {
    try {
      count = (await store.list()).length;
      if (status.textContent === UNREADABLE) status.textContent = "";
    } catch {
      status.textContent ||= UNREADABLE;
    }
    enable();
  }

  /** Both controls are off until `work` ends. What it returns or why it failed is shown. */
  async function during(failure: string, work: () => Promise<string>) {
    busy = true;
    enable();
    status.textContent = "";
    try {
      status.textContent = await work();
    } catch (error) {
      status.textContent = error instanceof BackupError ? error.message : failure;
    }
    busy = false;
    enable();
    await refresh();
  }

  function backUp() {
    const day = today();
    const name = `outfits-${day}.backup`;
    return during("Couldn't save the backup", async () => {
      // Opened first, directly in the tap: later the browser may refuse.
      let handle;
      try {
        handle = await saveScreen?.(name);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return ""; // Dismissed.
        throw error;
      }
      const outfits = await store.list();
      if (handle) {
        const file = await handle.createWritable();
        await file.write(encodeBackup(outfits));
        await file.close();
      } else download(encodeBackup(outfits), name);
      try {
        memory().setItem(LAST, JSON.stringify({ day, ids: outfits.map((o) => o.id) }));
      } catch {
        // Not remembered: the file is saved all the same.
      }
      showLast(day);
      const done = `Backed up ${counted(outfits.length)}`;
      return handle ? done : `${done} to Downloads. Copy the file off this phone.`;
    });
  }

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = ""; // So the same file can be chosen again.
    if (!file) return;
    void during("Couldn't restore the backup", async () => {
      const saved = await decodeBackup(file);
      const added = missing(saved, await store.list());
      try {
        await store.addAll(added);
      } catch (error) {
        if (outOfSpace(error)) return "Your phone is out of space";
        throw error;
      }
      changed();
      const here = saved.length - added.length;
      const message = `Added ${counted(added.length)}.`;
      return here ? `${message} ${here} ${here === 1 ? "was" : "were"} already here.` : message;
    });
  });

  try {
    showLast(JSON.parse(memory().getItem(LAST) ?? "null")?.day);
  } catch {
    // Nothing usable is remembered.
  }
  enable();
  root.replaceChildren(
    el("h2", {}, "Your outfits"),
    last,
    el("div", { className: "row" }, save, el("label", {}, "Restore a backup", input)),
    el("p", {}, "A backup is not encrypted: anyone who can open the file can see your photos."),
    status,
  );
  return { refresh };
}
