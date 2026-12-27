import { localDay } from "./pick.js";
import { readPhoto } from "./photo.js";
import { mountSave } from "./save-page.js";
import { openStore } from "./store.js";
import { mountSuggest } from "./suggest-page.js";

const suggest = document.querySelector<HTMLElement>("#suggest")!;
const save = document.querySelector<HTMLElement>("#save")!;
const today = () => localDay(new Date());

try {
  const store = await openStore();
  mountSuggest(suggest, {
    store,
    today,
    addPhoto: (from) => document.getElementById(from)?.click(),
  });
  mountSave(save, { store, today, readPhoto });
} catch {
  suggest.textContent = "Couldn't open your outfits. Close this page and open it again.";
  save.hidden = true;
}
