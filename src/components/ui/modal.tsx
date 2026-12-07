"use client";

import React, { useEffect, useId, useRef } from "react";
import { Button } from "./button";
import { canTransitionDisplay } from "./drawer";

export type ModalSize = "sm" | "md" | "lg" | "xl";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: ModalSize;
  maxWidth?: string;
  bareBody?: boolean;
  dismissible?: boolean;
  closeDisabled?: boolean;
  headerExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}

export interface RectBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Returns true when client coordinates fall outside the dialog's border box. */
export function isPointerOutsideRect(clientX: number, clientY: number, rect: RectBounds): boolean {
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

/** Maps `dismissible` to the native `<dialog closedby="...">` attribute value. */
export function resolveModalClosedBy(dismissible: boolean): "any" | "none" {
  return dismissible ? "any" : "none";
}

/** Builds accessible naming attributes without pointing `aria-describedby` at a missing node. */
export function getModalAriaProps(
  titleId: string,
  descId: string,
  hasDescription: boolean,
): { "aria-labelledby": string; "aria-describedby"?: string } {
  return hasDescription
    ? { "aria-labelledby": titleId, "aria-describedby": descId }
    : { "aria-labelledby": titleId };
}

/**
 * Accessible modal dialog built on the native `<dialog>` element (`showModal()`).
 * Renders in the browser top layer with pinned header/footer, scrollable middle body,
 * and smooth `@starting-style` + `[data-closing]` entry/exit transitions.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  size = "md",
  maxWidth,
  bareBody = false,
  dismissible = true,
  closeDisabled = false,
  headerExtra,
  footer,
  children,
  className = "",
  id,
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const canDismiss = dismissible && !closeDisabled;
  const openRef = useRef(open);
  const dismissibleRef = useRef(canDismiss);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    openRef.current = open;
    dismissibleRef.current = canDismiss;
    onCloseRef.current = onClose;
  });

  // Sync `closedby` attribute so Chromium/Firefox support light-dismiss or lock cleanly.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    el.setAttribute("closedby", resolveModalClosedBy(canDismiss));
  }, [canDismiss]);

  // Synchronize open/close transitions with native `<dialog>` top-layer lifecycle.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    let cancelled = false;

    if (open) {
      el.removeAttribute("data-closing");
      if (!el.open && typeof el.showModal === "function") {
        el.showModal();
      }
      return;
    }

    if (!el.open) return;

    if (canTransitionDisplay()) {
      el.close();
      return;
    }

    el.setAttribute("data-closing", "");
    const animations =
      typeof el.getAnimations === "function" ? el.getAnimations({ subtree: true }) : [];

    const finishClose = () => {
      if (cancelled) return;
      el.removeAttribute("data-closing");
      if (el.open) {
        el.close();
      }
    };

    if (animations.length === 0) {
      finishClose();
    } else {
      void Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 400);
        }),
      ]).then(finishClose);
    }

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Handle native `cancel` (Escape) and `close` events, plus returnValue reset.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;

    const handleCancel = (e: Event) => {
      if (!dismissibleRef.current) {
        e.preventDefault();
        return;
      }
      if (!canTransitionDisplay()) {
        e.preventDefault();
        onCloseRef.current();
      }
    };

    const handleClose = () => {
      el.returnValue = "";
      el.removeAttribute("data-closing");
      if (openRef.current) {
        onCloseRef.current();
      }
    };

    el.addEventListener("cancel", handleCancel);
    el.addEventListener("close", handleClose);
    return () => {
      el.removeEventListener("cancel", handleCancel);
      el.removeEventListener("close", handleClose);
    };
  }, []);

  // Fallback for browsers without `<dialog closedby>`: dismiss only if BOTH press and release hit outside.
  useEffect(() => {
    const el = dialogRef.current;
    if (!el || !open || !canDismiss) return;
    if (typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype) {
      return;
    }

    let pressedOutside = false;

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isPointerOutsideRect(e.clientX, e.clientY, el.getBoundingClientRect());
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pressedOutside) return;
      pressedOutside = false;
      if (isPointerOutsideRect(e.clientX, e.clientY, el.getBoundingClientRect())) {
        onCloseRef.current();
      }
    };

    const onPointerCancel = () => {
      pressedOutside = false;
    };

    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("pointerup", onPointerUp);
    el.addEventListener("pointercancel", onPointerCancel);
    return () => {
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("pointerup", onPointerUp);
      el.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [open, canDismiss]);

  const ariaProps = getModalAriaProps(titleId, descId, Boolean(description));
  const classes = `qrew-ui-modal qrew-ui-modal--${size}${bareBody ? " qrew-ui-modal--bare-body" : ""} ${className}`.trim();
  const customWidthStyle = maxWidth
    ? ({ "--local-modal-max-width": maxWidth } as React.CSSProperties)
    : undefined;

  return (
    <dialog ref={dialogRef} id={id} className={classes} style={customWidthStyle} {...ariaProps}>
      <div className="qrew-ui-modal-header">
        <div className="qrew-ui-modal-heading">
          <h2 id={titleId} className="qrew-ui-modal-title">
            {title}
          </h2>
          {description ? (
            <p id={descId} className="qrew-ui-modal-desc">
              {description}
            </p>
          ) : null}
        </div>
        {headerExtra || dismissible ? (
          <div className="qrew-ui-modal-header-actions">
            {headerExtra}
            {dismissible ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                disabled={closeDisabled}
                aria-label="Close dialog"
                onClick={() => {
                  if (!closeDisabled) onClose();
                }}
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
            ) : null}
          </div>
        ) : null}
      </div>

      {bareBody ? children : <div className="qrew-ui-modal-body">{children}</div>}

      {footer ? <div className="qrew-ui-modal-footer">{footer}</div> : null}
    </dialog>
  );
}
