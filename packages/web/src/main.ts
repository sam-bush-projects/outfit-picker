import { localDay } from "./pick.js";
import { readPhoto } from "./photo.js";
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

try {
  const store = await openStore();
  mountSuggest(suggest, {
    store,
    today,
    addPhoto: (from) => document.getElementById(from)?.click(),
    weather,
  });
  mountSave(save, { store, today, readPhoto });
} catch {
  suggest.textContent = "Couldn't open your outfits. Close this page and open it again.";
  save.hidden = true;
}
