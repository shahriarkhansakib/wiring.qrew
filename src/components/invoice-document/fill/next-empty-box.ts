import type React from "react";

/** Marks a box that Tab and Enter visit in Fill. */
export const FILL_BOX = "data-fill-box";

interface Box {
  readonly value: string;
  readonly disabled: boolean;
}

/** The first empty box after `from`; from the start when `from` is `null`. */
export function nextEmptyBox<T extends Box>(boxes: readonly T[], from: T | null): T | undefined {
  const start = from ? boxes.indexOf(from) + 1 : 0;
  return boxes.slice(start).find((box) => !box.disabled && box.value.trim() === "");
}

export function fillBoxes(container: ParentNode): (HTMLInputElement | HTMLSelectElement)[] {
  return [...container.querySelectorAll<HTMLInputElement | HTMLSelectElement>(`[${FILL_BOX}]`)];
}

type Key = Pick<
  React.KeyboardEvent<HTMLElement>,
  "key" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey" | "target" | "currentTarget" | "preventDefault"
> & { readonly nativeEvent: { readonly isComposing: boolean } };

/**
 * Tab and Enter go to the next empty box. With none left Tab does what it always does, so the
 * keyboard is never trapped; Shift+Tab is left alone and also reaches the buttons.
 */
export function moveToNextEmpty(e: Key): void {
  if (e.key !== "Tab" && e.key !== "Enter") return;
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.nativeEvent.isComposing) return;
  const boxes = fillBoxes(e.currentTarget);
  const from = boxes.find((box) => box === e.target);
  if (!from) return;
  const next = nextEmptyBox(boxes, from);
  if (next || e.key === "Enter") e.preventDefault();
  next?.focus();
}
