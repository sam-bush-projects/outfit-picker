export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export const button = (label: string, onclick: () => void) =>
  el("button", { type: "button", onclick }, label);

/** A row of buttons, one per `[value, label]`, that shows which one was tapped. */
export function choices<T>(options: readonly (readonly [T, string])[], pick: (value: T) => void) {
  const row = el("div", { className: "row" });
  const buttons = new Map<T, HTMLButtonElement>();
  const press = (tapped?: HTMLButtonElement) => {
    for (const b of row.children) b.setAttribute("aria-pressed", String(b === tapped));
  };
  for (const [value, label] of options) {
    const choice = button(label, () => {
      press(choice);
      pick(value);
    });
    buttons.set(value, choice);
    row.append(choice);
  }
  press();
  return {
    row,
    clear: () => press(),
    /** Marks `value` without calling `pick`. */
    mark: (value: T) => press(buttons.get(value)),
    choose: (value: T) => buttons.get(value)?.click(),
  };
}

export function photoView(alt: string) {
  const img = el("img", { alt });
  const release = () => {
    if (img.src) URL.revokeObjectURL(img.src);
    img.removeAttribute("src");
  };
  return {
    img,
    release,
    show({ bytes, type }: { bytes: ArrayBuffer; type: string }) {
      release();
      img.src = URL.createObjectURL(new Blob([bytes], { type }));
    },
  };
}
