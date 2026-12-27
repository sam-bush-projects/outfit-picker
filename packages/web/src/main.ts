/// <reference types="vite/client" />
import { localDay } from "./pick.js";
import { readPhoto } from "./photo.js";
import { protectOnSave } from "./protect.js";
import { mountSave } from "./save-page.js";
import { openStore } from "./store.js";
import { mountSuggest } from "./suggest-page.js";
import { todaysHigh } from "./weather.js";

const suggest = document.querySelector<HTMLElement>("#suggest")!;
const save = document.querySelector<HTMLElement>("#save")!;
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
  mountSuggest(suggest, {
    store,
    today,
    addPhoto: (from) => document.getElementById(from)?.click(),
    weather,
  });
  const protectedStore = protectOnSave(store, {
    persist: async () => (await navigator.storage?.persist?.()) ?? false,
    memory: () => localStorage,
  });
  mountSave(save, { store: protectedStore, today, readPhoto });
} catch {
  suggest.textContent = "Couldn't open your outfits. Close this page and open it again.";
  save.hidden = true;
}
