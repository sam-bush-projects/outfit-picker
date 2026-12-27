import { vi } from "vitest";

/** Clicks the button with this exact text, once it is on the page, shown and enabled. */
export const tap = (root: HTMLElement, label: string) =>
  vi.waitFor(() => {
    const button = [...root.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === label && !b.disabled && !b.closest("[hidden]"),
    );
    if (!button) throw new Error(`no "${label}" button`);
    button.click();
  });
