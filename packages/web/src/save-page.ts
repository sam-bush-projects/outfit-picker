import { choices, el, photoView } from "./dom.js";
import { OCCASIONS, WARMTHS, type Occasion, type Photo, type Warmth } from "./pick.js";
import type { Store } from "./store.js";

type Deps = { store: Store; today: () => string; readPhoto: (file: File) => Promise<Photo> };

/** One choice of photos. `failures` holds a message for each photo not saved. */
type Batch = { files: File[]; camera: boolean; failures: Map<File, string> };
type Pending = { batch: Batch; index: number; photo: Photo; worn: string | null };

const which = ({ files }: Batch, index: number) =>
  files.length > 1 ? `photo ${index + 1} of ${files.length} (${files[index]!.name})` : "the photo";

export function mountSave(root: HTMLElement, { store, today, readPhoto }: Deps) {
  let current: Batch;
  let pending: Pending | null = null;
  let occasion: Occasion;

  const status = el("p", { role: "status" });
  const preview = photoView("The photo you are saving");
  const count = el("p");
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
    count,
    el("p", {}, "What is it for?"),
    occasions.row,
    warmthStep,
  );
  form.hidden = true;

  const report = ({ failures }: Batch, saved = false) => {
    status.textContent = failures.size ? [...failures.values()].join(" ") : saved ? "Saved" : "";
  };

  /** Shows the first photo from `from` on that can be read. Only one is read at a time. */
  async function show(batch: Batch, from: number) {
    for (let index = from; index < batch.files.length; index++) {
      let photo: Photo | null = null;
      try {
        photo = await readPhoto(batch.files[index]!);
      } catch {
        // Reported below, unless this choice has been replaced.
      }
      if (batch !== current) return;
      if (!photo) {
        batch.failures.set(
          batch.files[index]!,
          `Couldn't open ${which(batch, index)}. It may be damaged or a type this phone can't show.`,
        );
        report(batch);
        continue;
      }
      // A camera photo is of what you have on today.
      pending = { batch, index, photo, worn: batch.camera ? today() : null };
      preview.show(photo);
      count.textContent = batch.files.length > 1 ? `${index + 1} of ${batch.files.length}` : "";
      warmthStep.hidden = true;
      occasions.clear();
      warmths.clear();
      form.hidden = false;
      form.scrollIntoView?.({ block: "nearest" });
      return;
    }
  }

  async function save(warmth: Warmth) {
    const chosen = pending;
    if (!chosen) return;
    pending = null; // Before the await, so a second tap can't save it twice.
    form.hidden = true;
    const { batch, index, photo, worn } = chosen;
    const failure = await store.add({ photo, worn, occasion, warmth }).then(
      () => null,
      (error: unknown) =>
        error instanceof DOMException && error.name === "QuotaExceededError"
          ? "Your phone is out of space."
          : "Please try again.",
    );
    const file = batch.files[index]!;
    if (batch !== current) {
      // Other photos were chosen meanwhile: say what was lost, and leave them as they are.
      if (failure) {
        current.failures.set(file, `Couldn't save an earlier photo (${file.name}). ${failure}`);
        report(current);
      }
      return;
    }
    if (failure) batch.failures.set(file, `Couldn't save ${which(batch, index)}. ${failure}`);
    else batch.failures.delete(file);
    report(batch, !failure);
    if (failure && index === batch.files.length - 1) {
      pending = chosen; // Nothing is waiting, so it stays to be tapped again.
      form.hidden = false;
    } else await show(batch, index + 1);
  }

  function source(id: string, label: string, camera: boolean) {
    const input = el("input", { id, type: "file", accept: "image/*", multiple: !camera });
    if (camera) input.setAttribute("capture", "environment");
    input.addEventListener("change", () => {
      const files = Array.from(input.files ?? []); // A copy: the reset below empties the list.
      input.value = ""; // So the same photo can be chosen again.
      if (!files.length) return;
      current = { files, camera, failures: new Map() };
      pending = null;
      form.hidden = true;
      report(current);
      void show(current, 0);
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
    status, // Above the photo: below it, a message would be off a phone's screen.
    form,
  );
}
