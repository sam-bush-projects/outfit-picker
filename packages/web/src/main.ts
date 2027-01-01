/// <reference types="vite/client" />
import { mountBackup } from "./backup-page.js";
import { mountOutfits } from "./outfits-page.js";
import { localDay } from "./pick.js";
import { readPhoto } from "./photo.js";
import { protectOnSave } from "./protect.js";
import { mountSave } from "./save-page.js";
import { openStore } from "./store.js";
import { mountSuggest } from "./suggest-page.js";
import { todaysHigh } from "./weather.js";

declare global {
  interface Window {
    // TypeScript's DOM types lack it.
    showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileSystemFileHandle>;
  }
}

const suggest = document.querySelector<HTMLElement>("#suggest")!;
const save = document.querySelector<HTMLElement>("#save")!;
// A page without the section, as in `test/weather.test.ts`, still starts.
const backup = document.querySelector<HTMLElement>("#backup") ?? document.createElement("section");
const today = () => localDay(new Date());
const weather = {
  // Without a clear "granted", location is asked for only when it is tapped.
  allowed: async () => {
    try {
      return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
    } catch {
      return false;
    }
  },
  high: () => todaysHigh({ geolocation: navigator.geolocation, fetch }),
};

// In a build only, where `sw.js` exists. Without it the app still works, but not offline.
if (import.meta.env.PROD) navigator.serviceWorker?.register("/sw.js").catch(() => {});

try {
  const store = await openStore();
  const suggestion = mountSuggest(suggest, {
    store,
    today,
    addPhoto: (from) => document.getElementById(from)?.click(),
    weather,
  });
  const protectedStore = protectOnSave(store, {
    persist: async () => (await navigator.storage?.persist?.()) ?? false,
    memory: () => localStorage,
    installed: matchMedia("(display-mode: standalone)").matches,
  });
  const browser = document.createElement("div");
  const outfits = mountOutfits(browser, {
    store: protectedStore,
    changed: () => {
      suggestion.clear();
      void yours.refresh(); // The reminder and the backup button depend on how many there are.
    },
  });
  const yours = mountBackup(backup, {
    store: protectedStore,
    today,
    memory: () => localStorage,
    changed: () => {
      suggestion.clear();
      outfits.reset();
    },
    restoring: outfits.holdUndo,
    ...(window.showSaveFilePicker && {
      saveScreen: (suggestedName: string) => window.showSaveFilePicker!({ suggestedName }),
    }),
  });
  backup.append(browser); // After the mount above, which replaces what the section holds.
  void yours.refresh();
  const add: typeof protectedStore.add = async (outfit) => {
    await protectedStore.add(outfit);
    suggestion.saved();
    // Not awaited: it must never fail or delay a save.
    void yours.refresh();
  };
  mountSave(save, { store: { ...protectedStore, add }, today, readPhoto });
} catch {
  suggest.textContent = "Couldn't open your outfits. Close this page and open it again.";
  save.hidden = true;
  backup.hidden = true;
}
