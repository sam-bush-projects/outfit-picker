import { button, choices, el, photoView } from "./dom.js";
import {
  labelOf,
  newest,
  OCCASIONS,
  showDay,
  WARMTHS,
  type Occasion,
  type Outfit,
} from "./pick.js";
import type { Store } from "./store.js";

const UNREADABLE = "Couldn't open your outfits";

type Deps = {
  store: Store;
  /** Called after a tag is saved, a delete or an Undo, which changes what can be suggested. */
  changed?: () => void;
};

const wornText = (worn: string | null) => (worn ? `Last worn ${showDay(worn)}` : "Not worn yet");

/** The saved outfits by occasion, to fix a wrong tag or delete one. Closed until it is asked for. */
export function mountOutfits(root: HTMLElement, { store, changed }: Deps) {
  /** Counts the taps that change what is shown, so a late read never replaces a newer view. */
  let taps = 0;
  let occasion: Occasion;
  let photos: ReturnType<typeof photoView>[] = [];

  const status = el("p", { role: "status" });
  const see = button("See my outfits", () => {
    tapped();
    see.hidden = true;
    browse.hidden = false;
  });
  const occasions = choices(OCCASIONS, (value) => {
    occasion = value;
    void showList();
  });
  const list = el("div");
  const browse = el("div", {}, occasions.row, list);
  browse.hidden = true;
  const detail = el("div");
  /** "Deleted" and its Undo, apart from the status line so that a tap doesn't take them away. */
  const deleted = el("div");
  let held = false;
  /** Turns the Undo that is offered now on or off. */
  let enableUndo = () => {};

  function tapped() {
    status.textContent = "";
    return ++taps;
  }

  /** Takes every photo off the page and frees it. */
  function drop() {
    for (const photo of photos) photo.release();
    photos = [];
    list.replaceChildren();
    detail.replaceChildren();
  }

  function view(alt: string, outfit: Outfit) {
    const photo = photoView(alt);
    photo.show(outfit.photo);
    photos.push(photo);
    return photo.img;
  }

  async function showList() {
    const tap = tapped();
    drop();
    browse.hidden = false;
    const outfits = await store.list().catch(() => null);
    if (tap !== taps) return;
    if (!outfits) {
      status.textContent = UNREADABLE;
      return;
    }
    const found = newest(outfits, occasion);
    if (!found.length) {
      const label = labelOf(OCCASIONS, occasion);
      return list.replaceChildren(el("p", {}, `Nothing saved for ${label} yet`));
    }
    const small = found.map((outfit, i) => {
      const alt = `Outfit ${i + 1}: ${labelOf(WARMTHS, outfit.warmth)}. ${wornText(outfit.worn)}`;
      const tile = button("", () => void open(outfit.id));
      tile.append(view(alt, outfit));
      return tile;
    });
    list.replaceChildren(el("div", { className: "grid" }, ...small));
  }

  /** A row with the saved tag marked. A tap on another one saves it at once. */
  function tagRow<T>(
    options: readonly (readonly [T, string])[],
    tag: T,
    save: (value: T) => Promise<void>,
  ) {
    let marked = tag;
    let saved = tag;
    let latest = 0;
    const tags = choices(options, (value) => {
      status.textContent = "";
      if (value === marked) return;
      marked = value;
      const mine = ++latest;
      void save(value).then(
        () => {
          saved = value;
          changed?.();
        },
        () => {
          if (mine !== latest) return; // A newer tap in this row decides what is marked.
          marked = saved;
          tags.mark(saved);
          status.textContent = "Couldn't save";
        },
      );
    });
    tags.mark(tag);
    return tags.row;
  }

  /** A message can be off the screen of a phone, so it is scrolled to. */
  function fail(message: string) {
    status.textContent = message;
    status.scrollIntoView?.({ block: "nearest" });
  }

  /** Off while a restore runs, which may bring the same outfit back: both would store it. */
  function holdUndo(on: boolean) {
    held = on;
    enableUndo();
  }

  function offerUndo(outfit: Outfit) {
    let undoing = false;
    const undo = button("Undo", async () => {
      status.textContent = "";
      undoing = true; // Or a double tap would store it twice.
      enableUndo();
      try {
        await store.addAll([outfit]); // With its id, so it is in the same place and backups.
      } catch {
        undoing = false;
        enableUndo();
        return fail("Couldn't undo");
      }
      row.remove();
      changed?.();
      if (!browse.hidden) void showList();
    });
    enableUndo = () => (undo.disabled = undoing || held);
    enableUndo();
    const row = el("div", {}, el("p", { role: "status" }, "Deleted"), undo);
    deleted.replaceChildren(row);
  }

  async function remove(id: number, trigger: HTMLButtonElement) {
    status.textContent = "";
    trigger.disabled = true;
    const tap = taps;
    let outfit: Outfit;
    try {
      outfit = await store.remove(id);
    } catch {
      trigger.disabled = false;
      return fail("Couldn't delete");
    }
    offerUndo(outfit);
    changed?.();
    // Another outfit that was opened meanwhile stays.
    if (tap !== taps && browse.hidden) return;
    await showList();
    deleted.scrollIntoView?.({ block: "nearest" });
  }

  async function open(id: number) {
    const tap = tapped();
    const outfit = await store.get(id).catch(() => undefined); // Read again: it may have changed.
    if (tap !== taps) return;
    if (!outfit) {
      status.textContent = UNREADABLE;
      return;
    }
    drop();
    browse.hidden = true;
    const trash = button("Delete", () => void remove(id, trash));
    detail.replaceChildren(
      button("Back", () => void showList()),
      view("Your outfit", outfit),
      el("p", {}, wornText(outfit.worn)),
      tagRow(OCCASIONS, outfit.occasion, (value) => store.setTags(id, { occasion: value })),
      tagRow(WARMTHS, outfit.warmth, (warmth) => store.setTags(id, { warmth })),
      trash,
    );
    root.scrollIntoView?.({ block: "nearest" });
  }

  /** Back to closed and without an Undo, after the outfits have changed underneath. */
  function reset() {
    tapped();
    drop();
    deleted.replaceChildren(); // A restore may have brought it back already.
    occasions.clear();
    browse.hidden = true;
    see.hidden = false;
  }

  root.replaceChildren(status, deleted, see, browse, detail); // Status first: lower, it can be off screen.
  return { reset, holdUndo };
}
