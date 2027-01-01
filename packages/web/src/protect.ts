import type { Store } from "./store.js";

const ASKED = "asked-to-protect";
/** Kept under `ASKED` once the installed app has asked. Before that it holds "yes". */
const INSTALLED = "installed";

type Deps = {
  persist?: () => Promise<boolean>;
  memory: () => Pick<globalThis.Storage, "getItem" | "setItem">;
  /** Whether the app was opened from the home screen. */
  installed?: boolean;
};

/**
 * After the first save, asks the browser once not to clear the outfits when space runs low.
 * A browser may refuse until the app is installed, so it is asked once more after that.
 */
export function protectOnSave(store: Store, { persist, memory, installed }: Deps): Store {
  let asked = false; // Holds it to once per opening when `memory` can't be used.

  async function ask() {
    if (asked || !persist) return;
    asked = true;
    try {
      const kept = memory();
      const before = kept.getItem(ASKED);
      if (before === INSTALLED || (before && !installed)) return;
      kept.setItem(ASKED, installed ? INSTALLED : "yes");
    } catch {
      // Not remembered: ask anyway.
    }
    await persist();
  }

  try {
    // At once, not after a save: every outfit may already be there when the app is installed.
    if (installed && memory().getItem(ASKED)) ask().catch(() => {});
  } catch {
    // Nothing is remembered: it is asked after the next save.
  }

  return {
    ...store,
    add: async (outfit) => {
      await store.add(outfit);
      // Not awaited: the answer must never fail or delay a save.
      ask().catch(() => {});
    },
    addAll: async (outfits) => {
      const ids = await store.addAll(outfits);
      if (ids.length) ask().catch(() => {});
      return ids;
    },
  };
}
