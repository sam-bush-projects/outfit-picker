import { button, choices, el, photoView } from "./dom.js";
import {
  labelOf,
  OCCASIONS,
  suggest,
  WARMTHS,
  type Occasion,
  type Outfit,
  type Suggestion,
  type Warmth,
} from "./pick.js";
import type { Store } from "./store.js";

type Deps = {
  store: Store;
  today: () => string;
  addPhoto?: (from: "take-photo" | "choose-photos") => void;
};

export function mountSuggest(root: HTMLElement, { store, today, addPhoto }: Deps) {
  let occasion: Occasion;
  let matches: Suggestion[] = [];
  let index = 0;
  /** Counts taps on an occasion or a warmth, so only the last one is answered. */
  let taps = 0;

  const view = photoView("Suggested outfit");
  const answer = el("div");
  const occasions = choices(OCCASIONS, (value) => {
    occasion = value;
    taps++;
    warmths.clear();
    warmthStep.hidden = false;
    answer.replaceChildren();
  });
  const warmths = choices(WARMTHS, (warmth) => void ask(warmth));
  const warmthStep = el("div", {}, el("p", {}, "How warm is it today?"), warmths.row);
  warmthStep.hidden = true;

  async function ask(warmth: Warmth) {
    const tap = ++taps;
    answer.replaceChildren(); // So nothing from the last answer can still be tapped.
    const outfits = await store.list().catch(() => null);
    if (tap !== taps) return;
    if (!outfits) return answer.replaceChildren(el("p", {}, "Couldn't open your outfits"));
    matches = suggest(outfits, occasion, warmth, today());
    index = 0;
    if (matches.length) return show();
    const label = labelOf(OCCASIONS, occasion);
    const nothing = outfits.some((o) => o.occasion === occasion)
      ? `Nothing for ${label} and ${labelOf(WARMTHS, warmth)} yet`
      : `Nothing saved for ${label} yet`;
    const take = button("Take a photo", () => addPhoto?.("take-photo"));
    const choose = button("Choose photos", () => addPhoto?.("choose-photos"));
    answer.replaceChildren(el("p", {}, nothing), row(take, choose));
  }

  const row = (...buttons: HTMLButtonElement[]) => el("div", { className: "row" }, ...buttons);

  function show() {
    const match = matches[index];
    if (!match) {
      const again = button("Start again", () => {
        index = 0;
        show();
      });
      return answer.replaceChildren(el("p", {}, "That's all of them"), row(again));
    }
    const { outfit, reason } = match;
    view.show(outfit.photo);
    const wear = button("Wear it", () => void wearIt(outfit, wear, another));
    wear.className = "primary";
    const another = button("Show another", () => {
      index++;
      show();
    });
    answer.replaceChildren(el("p", {}, reason ?? ""), view.img, row(wear, another));
    answer.scrollIntoView?.({ block: "nearest" });
  }

  /** True if saved and `from` is still shown: a late result never replaces a newer answer. */
  async function record(id: number, worn: string | null, from: HTMLButtonElement) {
    const saved = await store.setWorn(id, worn).then(
      () => true,
      () => false,
    );
    if (!answer.contains(from)) return false;
    if (!saved) answer.append(el("p", { role: "status" }, "Couldn't save"));
    return saved;
  }

  /** `outfit.worn` still holds the day from before, which Undo writes back. */
  async function wearIt(outfit: Outfit, wear: HTMLButtonElement, another: HTMLButtonElement) {
    wear.disabled = another.disabled = true;
    if (!(await record(outfit.id, today(), wear))) {
      wear.disabled = another.disabled = false;
      return;
    }
    const undo = button("Undo", async () => {
      if (await record(outfit.id, outfit.worn, undo)) show();
    });
    const done = el("p", { role: "status" }, "Enjoy your day");
    answer.replaceChildren(view.img, done, row(undo));
  }

  root.replaceChildren(el("h2", {}, "What to wear"), occasions.row, warmthStep, answer);
}
