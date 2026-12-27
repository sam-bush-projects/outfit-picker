import { button, choices, el, photoView } from "./dom.js";
import { OCCASIONS, pick, WARMTHS, type Occasion, type Outfit, type Warmth } from "./pick.js";
import type { Store } from "./store.js";

export function mountSuggest(
  root: HTMLElement,
  { store, today }: { store: Store; today: () => string },
) {
  let occasion: Occasion;
  let matches: Outfit[] = [];
  let index = 0;

  const view = photoView("Suggested outfit");
  const answer = el("div");
  const occasions = choices(OCCASIONS, (value) => {
    occasion = value;
    warmths.clear();
    warmthStep.hidden = false;
    answer.replaceChildren();
  });
  const warmths = choices(WARMTHS, (warmth) => void ask(warmth));
  const warmthStep = el("div", {}, el("p", {}, "How warm is it today?"), warmths.row);
  warmthStep.hidden = true;

  async function ask(warmth: Warmth) {
    const asked = occasion;
    const outfits = await store.list().catch(() => null);
    if (asked !== occasion) return; // Another occasion was tapped meanwhile.
    if (!outfits) return answer.replaceChildren(el("p", {}, "Couldn't open your outfits"));
    matches = pick(outfits, occasion, warmth);
    index = 0;
    show();
  }

  function show() {
    const outfit = matches[index];
    if (!outfit) return answer.replaceChildren(el("p", {}, "Nothing saved for this yet"));
    view.show(outfit.photo);
    const wear = button("Wear it", () => void wearIt(outfit, wear));
    wear.className = "primary";
    const another = button("Show another", () => {
      index = (index + 1) % matches.length;
      show();
    });
    answer.replaceChildren(view.img, el("div", { className: "row" }, wear, another));
    answer.scrollIntoView?.({ block: "nearest" });
  }

  async function record(id: number, worn: string | null) {
    try {
      await store.setWorn(id, worn);
      return true;
    } catch {
      answer.append(el("p", { role: "status" }, "Couldn't save"));
      return false;
    }
  }

  /** `outfit.worn` still holds the day from before, which Undo writes back. */
  async function wearIt(outfit: Outfit, wear: HTMLButtonElement) {
    wear.disabled = true;
    wear.disabled = await record(outfit.id, today());
    if (!wear.disabled) return;
    const undo = button("Undo", async () => {
      if (await record(outfit.id, outfit.worn)) show();
    });
    const done = el("p", { role: "status" }, "Enjoy your day");
    answer.replaceChildren(view.img, done, el("div", { className: "row" }, undo));
  }

  root.replaceChildren(el("h2", {}, "What to wear"), occasions.row, warmthStep, answer);
}
