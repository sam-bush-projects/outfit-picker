import { BackupError, decodeBackup, encodeBackup, isDay, missing } from "./backup.js";
import { button, el } from "./dom.js";
import { showDay } from "./pick.js";
import type { Store } from "./store.js";

const LAST = "last-backup";

type Deps = {
  store: Store;
  today: () => string;
  /** The phone's save screen. Some browsers have none. */
  saveScreen?: (name: string) => Promise<Pick<FileSystemFileHandle, "createWritable">>;
  memory: () => Pick<Storage, "getItem" | "setItem">;
};

export function mountBackup(root: HTMLElement, { store, today, saveScreen, memory }: Deps) {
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
  async function refresh() {
    count = (await store.list()).length;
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
    if (!saveScreen) {
      status.textContent = "This browser can't save a backup yet.";
      return;
    }
    const day = today();
    return during("Couldn't save the backup", async () => {
      // Opened first, directly in the tap: later the browser may refuse.
      let handle;
      try {
        handle = await saveScreen(`outfits-${day}.backup`);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return ""; // Dismissed.
        throw error;
      }
      const outfits = await store.list();
      const file = await handle.createWritable();
      await file.write(encodeBackup(outfits));
      await file.close();
      try {
        memory().setItem(LAST, JSON.stringify({ day, ids: outfits.map((o) => o.id) }));
      } catch {
        // Not remembered: the file is saved all the same.
      }
      showLast(day);
      return `Backed up ${outfits.length} ${outfits.length === 1 ? "outfit" : "outfits"}`;
    });
  }

  input.addEventListener("change", () => {
    const file = input.files?.[0];
    input.value = ""; // So the same file can be chosen again.
    if (!file) return;
    void during("Couldn't restore the backup", async () => {
      const saved = await decodeBackup(file);
      await store.addAll(missing(saved, await store.list()));
      return "Restored";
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
