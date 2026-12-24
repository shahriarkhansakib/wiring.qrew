"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Button } from "./button";

let supportsDisplayTransition: boolean | undefined;

export function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (
    typeof window === "undefined" ||
    !window.CSS?.supports?.("transition-behavior", "allow-discrete") ||
    !document.body
  ) {
    return false;
  }
  const probe = document.createElement("div");
  probe.style.cssText = "transition: display 1s allow-discrete !important; display: block;";
  document.body.appendChild(probe);
  getComputedStyle(probe).getPropertyValue("display");
  probe.style.display = "none";
  supportsDisplayTransition = getComputedStyle(probe).display === "block";
  probe.remove();
  return supportsDisplayTransition;
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  side?: "right" | "left";
  /** `lg` for content with a table. */
  size?: "md" | "lg";
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = "right",
  size = "md",
}: DrawerProps) {
  const titleId = useId();
  const descId = useId();
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const [initialHidden] = useState(() => !open);

  useEffect(() => {
    const el = backdropRef.current;
    if (!el) return;

    let cancelled = false;

    if (open) {
      el.removeAttribute("data-closing");
      el.hidden = false;
      return;
    }

    if (el.hidden) return;

    if (canTransitionDisplay()) {
      el.hidden = true;
      return;
    }

    el.setAttribute("data-closing", "");
    const animations =
      typeof el.getAnimations === "function" ? el.getAnimations({ subtree: true }) : [];

    const finishClose = () => {
      if (cancelled) return;
      if (el.hasAttribute("data-closing")) {
        el.removeAttribute("data-closing");
        el.hidden = true;
      }
    };

    if (animations.length === 0) {
      finishClose();
    } else {
      void Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 600);
        }),
      ]).then(finishClose);
    }

    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  return (
    <div
      ref={backdropRef}
      hidden={initialHidden}
      className={`qrew-ui-drawer-backdrop qrew-ui-drawer-backdrop--${side}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="qrew-ui-drawer-panel"
        style={
          size === "lg" ? ({ "--local-drawer-width": "760px" } as React.CSSProperties) : undefined
        }
      >
        <div className="qrew-ui-drawer-header">
          <div style={{ minWidth: 0 }}>
            <h3 id={titleId} className="qrew-ui-drawer-title">
              {title}
            </h3>
            {description ? (
              <p id={descId} className="qrew-ui-drawer-desc">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Close drawer"
            onClick={onClose}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </Button>
        </div>

        <div className="qrew-ui-drawer-body">{children}</div>

        {footer ? <div className="qrew-ui-drawer-footer">{footer}</div> : null}
      </div>
    </div>
  );
}
