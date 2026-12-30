import type { Store } from "./store.js";

const ASKED = "asked-to-protect";

type Deps = {
  persist?: () => Promise<boolean>;
  memory: () => Pick<globalThis.Storage, "getItem" | "setItem">;
};

/** After the first save, asks the browser once not to clear the outfits when space runs low. */
export function protectOnSave(store: Store, { persist, memory }: Deps): Store {
  let asked = false; // Holds it to once per opening when `memory` can't be used.

  async function ask() {
    if (asked || !persist) return;
    asked = true;
    try {
      const kept = memory();
      if (kept.getItem(ASKED)) return;
      kept.setItem(ASKED, "yes");
    } catch {
      // Not remembered: ask anyway.
    }
    await persist();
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
