"use client";

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type DropdownMenuEntry =
  | {
      type?: "item";
      id: string;
      label: string;
      icon?: React.ReactNode;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      type: "separator";
      id: string;
    };

export interface DropdownMenuProps {
  trigger: React.ReactNode;
  items: DropdownMenuEntry[];
  align?: "left" | "right";
  className?: string;
}

export interface RectLike {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface ViewportLike {
  width: number;
  height: number;
}

export interface DropdownPositionOptions {
  align?: "left" | "right";
  offset?: number;
  viewportPadding?: number;
}

export interface DropdownPositionResult {
  top: number;
  left: number;
  placement: "bottom" | "top";
  effectiveAlign: "left" | "right";
  triggerVisible: boolean;
}

const DEFAULT_OFFSET = 6;
const DEFAULT_VIEWPORT_PADDING = 8;

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Computes fixed-viewport coordinates for a portaled dropdown panel, flipping
 * horizontally/vertically and clamping within safe viewport padding.
 */
export function computeDropdownPosition(
  triggerRect: RectLike,
  panelSize: SizeLike,
  viewport: ViewportLike,
  options: DropdownPositionOptions = {},
): DropdownPositionResult {
  const align = options.align ?? "left";
  const offset = options.offset ?? DEFAULT_OFFSET;
  const pad = options.viewportPadding ?? DEFAULT_VIEWPORT_PADDING;

  if (
    !Number.isFinite(viewport.width) ||
    !Number.isFinite(viewport.height) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  ) {
    return {
      top: Math.round(triggerRect.bottom + offset),
      left: Math.round(triggerRect.left),
      placement: "bottom",
      effectiveAlign: align,
      triggerVisible: true,
    };
  }

  const triggerVisible =
    triggerRect.bottom > 0 &&
    triggerRect.top < viewport.height &&
    triggerRect.right > 0 &&
    triggerRect.left < viewport.width;

  const leftCandidate = triggerRect.left;
  const rightCandidate = triggerRect.right - panelSize.width;

  let effectiveAlign: "left" | "right" = align;
  let left = align === "left" ? leftCandidate : rightCandidate;

  if (align === "left") {
    if (leftCandidate + panelSize.width > viewport.width - pad && rightCandidate >= pad) {
      effectiveAlign = "right";
      left = rightCandidate;
    }
  } else if (rightCandidate < pad && leftCandidate + panelSize.width <= viewport.width - pad) {
    effectiveAlign = "left";
    left = leftCandidate;
  }

  const maxLeft = Math.max(pad, viewport.width - pad - panelSize.width);
  left = Math.min(Math.max(left, pad), maxLeft);

  const spaceBelow = viewport.height - pad - (triggerRect.bottom + offset);
  const spaceAbove = triggerRect.top - offset - pad;

  let placement: "bottom" | "top";
  let top: number;
  if (panelSize.height <= spaceBelow || spaceBelow >= spaceAbove) {
    placement = "bottom";
    top = triggerRect.bottom + offset;
  } else {
    placement = "top";
    top = triggerRect.top - offset - panelSize.height;
  }

  const maxTop = Math.max(pad, viewport.height - pad - panelSize.height);
  top = Math.min(Math.max(top, pad), maxTop);

  return {
    top: Math.round(top),
    left: Math.round(left),
    placement,
    effectiveAlign,
    triggerVisible,
  };
}

/**
 * Invokes a dropdown entry's action if it is an enabled item.
 * Returns true when the menu should close after activation.
 */
export function activateDropdownEntry(entry: DropdownMenuEntry): boolean {
  if (entry.type === "separator" || entry.disabled) {
    return false;
  }
  entry.onSelect();
  return true;
}

export function DropdownMenu({
  trigger,
  items,
  align = "left",
  className = "",
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const positionPanel = useCallback(
    (closeIfHidden: boolean) => {
      const triggerEl = triggerRef.current;
      const panelEl = panelRef.current;
      if (!triggerEl || !panelEl) return;

      const triggerRect = triggerEl.getBoundingClientRect();
      const panelRect = panelEl.getBoundingClientRect();
      const pos = computeDropdownPosition(
        triggerRect,
        { width: panelRect.width, height: panelRect.height },
        { width: window.innerWidth, height: window.innerHeight },
        { align },
      );

      if (closeIfHidden && !pos.triggerVisible) {
        setOpen(false);
        return;
      }

      panelEl.style.top = `${pos.top}px`;
      panelEl.style.left = `${pos.left}px`;
      panelEl.dataset.placement = pos.placement;
      panelEl.dataset.align = pos.effectiveAlign;
    },
    [align],
  );

  useIsomorphicLayoutEffect(() => {
    if (!open) return;

    positionPanel(false);

    const onScrollOrResize = () => {
      positionPanel(true);
    };

    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, positionPanel, items]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      const insideRoot = Boolean(rootRef.current && target && rootRef.current.contains(target));
      const insidePanel = Boolean(panelRef.current && target && panelRef.current.contains(target));
      if (!insideRoot && !insidePanel) {
        setOpen(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.querySelector<HTMLElement>("button, [tabindex], a")?.focus();
        return;
      }

      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") {
        return;
      }

      const panelEl = panelRef.current;
      if (!panelEl) return;

      const enabledItems = Array.from(
        panelEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'),
      );
      if (enabledItems.length === 0) return;

      e.preventDefault();
      const activeIdx = enabledItems.findIndex((el) => el === document.activeElement);

      if (e.key === "Home") {
        enabledItems[0].focus();
      } else if (e.key === "End") {
        enabledItems[enabledItems.length - 1].focus();
      } else if (e.key === "ArrowDown") {
        const nextIdx = activeIdx >= 0 ? (activeIdx + 1) % enabledItems.length : 0;
        enabledItems[nextIdx].focus();
      } else if (e.key === "ArrowUp") {
        const prevIdx =
          activeIdx >= 0
            ? (activeIdx - 1 + enabledItems.length) % enabledItems.length
            : enabledItems.length - 1;
        enabledItems[prevIdx].focus();
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const portalTarget = typeof document !== "undefined" ? document.body : null;

  return (
    <div ref={rootRef} className={`qrew-ui-dropdown ${className}`.trim()}>
      <span
        ref={triggerRef}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        style={{ display: "inline-flex" }}
      >
        {trigger}
      </span>

      {open && portalTarget
        ? createPortal(
            <div ref={panelRef} id={menuId} role="menu" className="qrew-ui-dropdown-panel">
              {items.map((entry) => {
                if (entry.type === "separator") {
                  return <div key={entry.id} className="qrew-ui-dropdown-sep" role="separator" />;
                }
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="menuitem"
                    disabled={entry.disabled}
                    className={`qrew-ui-dropdown-item ${entry.danger ? "qrew-ui-dropdown-item--danger" : ""}`.trim()}
                    onClick={() => {
                      if (activateDropdownEntry(entry)) {
                        setOpen(false);
                      }
                    }}
                  >
                    {entry.icon ? (
                      <span style={{ display: "inline-flex", alignItems: "center" }}>
                        {entry.icon}
                      </span>
                    ) : null}
                    <span>{entry.label}</span>
                  </button>
                );
              })}
            </div>,
            portalTarget,
          )
        : null}
    </div>
  );
}
