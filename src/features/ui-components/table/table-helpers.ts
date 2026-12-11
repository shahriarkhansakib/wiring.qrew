import type { AllColKey, ColKey } from "./types";

/** Creates a record initialized with the same value for every filterable table column. */
export function createColRecord<T>(value: T): Record<ColKey, T> {
  return {
    recordId: value,
    spentBy: value,
    category: value,
    amount: value,
    date: value,
    archivedAt: value,
    file: value,
  };
}

/** Merges a reordered subset of visible columns back into the full column order, preserving hidden positions. */
export function mergeVisibleColOrder(
  reorderedVisible: AllColKey[],
  baseOrder: AllColKey[],
): AllColKey[] {
  const visibleSet = new Set(reorderedVisible);
  const queue = [...reorderedVisible];
  return baseOrder.map((id) => (visibleSet.has(id) && queue.length > 0 ? queue.shift()! : id));
}

export interface FloatingMenuAnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

/** Computes `--local-menu-*` CSS custom property values for fixed-position floating menus. */
export function computeFloatingMenuVars(
  rect: FloatingMenuAnchorRect,
  viewport: ViewportSize,
  menuWidth: number,
): Record<string, string> {
  const safeWidth = Number.isFinite(viewport.width) && viewport.width > 0 ? viewport.width : 1024;
  const safeHeight = Number.isFinite(viewport.height) && viewport.height > 0 ? viewport.height : 768;
  const requestedWidth = Number.isFinite(menuWidth) && menuWidth > 0 ? menuWidth : 200;

  const effectiveWidth = Math.min(requestedWidth, Math.max(200, safeWidth - 24));
  const spaceBelow = safeHeight - rect.bottom;

  let top = `${rect.bottom + 6}px`;
  let bottom = "auto";
  if (spaceBelow < 240 && rect.top > spaceBelow) {
    top = "auto";
    bottom = `${Math.max(8, safeHeight - rect.top + 6)}px`;
  }

  let left = `${Math.max(12, rect.left)}px`;
  let right = "auto";
  if (rect.left + effectiveWidth > safeWidth - 12) {
    const maxRight = Math.max(12, safeWidth - effectiveWidth - 12);
    left = "auto";
    right = `${Math.min(maxRight, Math.max(12, safeWidth - rect.right))}px`;
  }

  return {
    "--local-menu-top": top,
    "--local-menu-bottom": bottom,
    "--local-menu-left": left,
    "--local-menu-right": right,
    "--local-menu-min-width": `${effectiveWidth}px`,
  };
}
