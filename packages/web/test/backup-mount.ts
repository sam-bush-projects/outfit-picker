import { mountBackup } from "../src/backup-page.js";
import type { Store } from "../src/store.js";

export const today = () => "2026-12-29";

type SaveScreen = NonNullable<Parameters<typeof mountBackup>[1]["saveScreen"]>;

export function remembering() {
  const kept = new Map<string, string>();
  const setItem = (key: string, value: string) => void kept.set(key, value);
  return { kept, storage: { getItem: (key: string) => kept.get(key) ?? null, setItem } };
}

/** The "Your outfits" area over `store`, with its two controls and its status line. */
export async function mount(
  store: Store,
  saveScreen?: SaveScreen,
  memory = remembering(),
  changed = () => {},
) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const deps = {
    store,
    today,
    changed,
    memory: () => memory.storage,
    ...(saveScreen && { saveScreen }),
  };
  const page = mountBackup(root, deps);
  await page.refresh();
  const named = <T extends Element>(tag: string) =>
    [...root.querySelectorAll<T & Element>(tag)].find((e) =>
      /^(Save|Restore) a backup$/.test(e.textContent!.trim()),
    )!;
  const save = named<HTMLButtonElement>("button");
  const input = named<HTMLLabelElement>("label").querySelector<HTMLInputElement>("input")!;
  const status = () => root.querySelector("[role=status]")!.textContent;
  return { root, page, save, input, status, kept: memory.kept };
}
