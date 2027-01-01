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
import { warmthFor } from "./weather.js";

type Weather = {
  /** True if location may be read without asking. */
  allowed: () => Promise<boolean>;
  /** Today's high in °C, or null. */
  high: () => Promise<number | null>;
};

type Deps = {
  store: Store;
  today: () => string;
  addPhoto?: (from: "take-photo" | "choose-photos") => void;
  weather?: Weather;
};

export function mountSuggest(root: HTMLElement, { store, today, addPhoto, weather }: Deps) {
  let occasion: Occasion;
  let matches: Suggestion[] = [];
  let index = 0;
  /** Counts the taps that change the answer, so nothing late replaces a newer one. */
  let taps = 0;
  let fetched: { day: string; high: number } | null = null;

  const view = photoView("Suggested outfit");
  const answer = el("div");
  /** Says that "Wear it" or its Undo failed. Apart from the answer, which a later tap replaces. */
  const failed = el("p", { role: "status" });
  /** The message that there is nothing for these tags, while it is the answer. */
  let nothing: HTMLElement | null = null;
  const occasions = choices(OCCASIONS, (value) => {
    occasion = value;
    failed.textContent = "";
    clear();
    warmthStep.hidden = false;
    if (todays() !== null) return useHigh();
    const tap = taps;
    void weather?.allowed().then((allowed) => {
      if (allowed && tap === taps) void locate();
    });
  });
  const warmths = choices(WARMTHS, (warmth) => void ask(warmth));

  const note = el("p", { role: "status" });
  const useLocation = button("Use my location", () => void locate());
  const credit = el(
    "a",
    { href: "https://open-meteo.com/", className: "credit" },
    "Weather data by Open-Meteo.com",
  );
  const question = el("p", {}, "How warm is it today?");
  const warmthStep = el("div", {}, question, warmths.row, note, useLocation, credit);
  warmthStep.hidden = true;

  const todays = () => (fetched?.day === today() ? fetched.high : null);

  /** Shows today's temperature if there is one, and drops any other weather message. */
  function showWeather() {
    const high = todays();
    note.textContent =
      high === null
        ? ""
        : `Feels like up to ${Math.round(high)} °C (${Math.round(high * 1.8 + 32)} °F) today`;
    credit.hidden = high === null;
    useLocation.hidden = !weather || high !== null;
  }

  function tapped() {
    taps++;
    showWeather();
  }

  /** Drops the warmth and the answer, on a new occasion or changed outfits. Counts as a tap. */
  function clear() {
    tapped();
    warmths.clear();
    answer.replaceChildren();
  }

  function useHigh() {
    const warmth = warmthFor(todays());
    if (warmth) warmths.choose(warmth);
  }

  /** Asking is not a tap that changes the answer, so it leaves one already on its way. */
  async function locate() {
    const tap = taps;
    const day = today();
    note.textContent = "Checking today's weather";
    const high = await weather!.high().catch(() => null);
    if (tap !== taps) return;
    if (high === null) {
      note.textContent = "Couldn't get today's weather. Tap how warm it is.";
      return;
    }
    fetched = { day, high };
    showWeather();
    useHigh();
  }

  async function ask(warmth: Warmth) {
    tapped();
    const tap = taps;
    answer.replaceChildren(); // So nothing from the last answer can still be tapped.
    const outfits = await store.list().catch(() => null);
    if (tap !== taps) return;
    if (!outfits) return answer.replaceChildren(el("p", {}, "Couldn't open your outfits"));
    matches = suggest(outfits, occasion, warmth, today());
    index = 0;
    if (matches.length) return show();
    const label = labelOf(OCCASIONS, occasion);
    const text = outfits.some((o) => o.occasion === occasion)
      ? `Nothing for ${label} and ${labelOf(WARMTHS, warmth)} yet`
      : `Nothing saved for ${label} yet`;
    const take = button("Take a photo", () => addPhoto?.("take-photo"));
    const choose = button("Choose photos", () => addPhoto?.("choose-photos"));
    nothing = el("p", {}, text);
    answer.replaceChildren(nothing, row(take, choose));
  }

  /** After a photo is saved, "nothing for these tags" may be wrong. Any other answer stays. */
  function saved() {
    if (answer.contains(nothing)) clear();
  }

  const row = (...buttons: HTMLButtonElement[]) => el("div", { className: "row" }, ...buttons);

  function show() {
    const match = matches[index];
    if (!match) {
      const again = button("Start again", () => {
        tapped();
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
      tapped();
      failed.textContent = "";
      index++;
      show();
    });
    answer.replaceChildren(el("p", {}, reason ?? ""), view.img, row(wear, another));
    answer.scrollIntoView?.({ block: "nearest" });
  }

  /**
   * True if it is saved and `from` is still shown: a late result never replaces a newer answer.
   * If it fails, `failure` shows in either case.
   */
  async function record(id: number, worn: string | null, from: HTMLButtonElement, failure: string) {
    failed.textContent = "";
    const saved = await store.setWorn(id, worn).then(
      () => true,
      () => false,
    );
    if (!saved) {
      failed.textContent = failure;
      failed.scrollIntoView?.({ block: "nearest" });
    }
    return saved && answer.contains(from);
  }

  /** `outfit.worn` still holds the day from before, which Undo writes back. */
  async function wearIt(outfit: Outfit, wear: HTMLButtonElement, another: HTMLButtonElement) {
    tapped();
    wear.disabled = another.disabled = true;
    if (!(await record(outfit.id, today(), wear, "Couldn't save what you wore"))) {
      wear.disabled = another.disabled = false;
      return;
    }
    const undo = button("Undo", async () => {
      tapped();
      if (await record(outfit.id, outfit.worn, undo, "Couldn't undo")) show();
    });
    const done = el("p", { role: "status" }, "Enjoy your day");
    answer.replaceChildren(view.img, done, row(undo));
  }

  root.replaceChildren(el("h2", {}, "What to wear"), occasions.row, warmthStep, failed, answer);
  return { clear, saved };
}
