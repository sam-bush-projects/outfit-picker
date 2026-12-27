import { choices, el, photoView } from "./dom.js";
import { OCCASIONS, WARMTHS, type Occasion, type Photo, type Warmth } from "./pick.js";
import type { Store } from "./store.js";

type Deps = { store: Store; today: () => string; readPhoto: (file: File) => Promise<Photo> };

export function mountSave(root: HTMLElement, { store, today, readPhoto }: Deps) {
  let pending: { photo: Photo; worn: string | null } | null = null;
  let occasion: Occasion;

  const status = el("p", { role: "status" });
  const preview = photoView("The photo you are saving");
  const occasions = choices(OCCASIONS, (value) => {
    occasion = value;
    warmthStep.hidden = false;
    warmthStep.scrollIntoView?.({ block: "nearest" });
  });
  const warmths = choices(WARMTHS, (warmth) => void save(warmth));
  const warmthStep = el("div", {}, el("p", {}, "For what weather?"), warmths.row);
  const form = el(
    "div",
    {},
    preview.img,
    el("p", {}, "What is it for?"),
    occasions.row,
    warmthStep,
  );
  form.hidden = true;

  async function save(warmth: Warmth) {
    const chosen = pending;
    if (!chosen) return;
    pending = null; // Before the await, so a second tap can't save it twice.
    form.hidden = true;
    const saved = await store.add({ ...chosen, occasion, warmth }).then(
      () => true,
      () => false,
    );
    status.textContent = saved ? "Saved" : "Couldn't save";
    if (saved || pending) return; // `pending`: another photo was chosen meanwhile.
    pending = chosen;
    form.hidden = false;
  }

  function source(id: string, label: string, camera: boolean) {
    const input = el("input", { id, type: "file", accept: "image/*" });
    if (camera) input.setAttribute("capture", "environment");
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      input.value = ""; // So the same photo can be chosen again.
      if (!file) return;
      pending = null;
      form.hidden = warmthStep.hidden = true;
      occasions.clear();
      warmths.clear();
      status.textContent = "";
      try {
        // A camera photo is of what you have on today.
        pending = { photo: await readPhoto(file), worn: camera ? today() : null };
        preview.show(pending.photo);
        form.hidden = false;
        form.scrollIntoView?.({ block: "nearest" });
      } catch {
        status.textContent = "Couldn't save";
      }
    });
    return el("label", {}, label, input);
  }

  root.replaceChildren(
    el("h2", {}, "Save an outfit"),
    el(
      "div",
      { className: "row" },
      source("take-photo", "Take a photo", true),
      source("choose-photos", "Choose photos", false),
    ),
    form,
    status,
  );
}
