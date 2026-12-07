"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Button,
  ConfirmDialog,
  Modal,
  QrewIcon,
  type ConfirmDialogVariant,
  type ModalSize,
} from "@/components/ui";
import type { IconName } from "@/lib/types";

export type ToastType = "success" | "danger" | "info" | "warning";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  action?: ToastAction | null;
  leaving?: boolean;
}

export interface ModalOptions {
  title: string;
  size?: ModalSize;
  containerClassName?: string;
  body?: React.ReactNode;
  footer?: React.ReactNode;
  content?: React.ReactNode;
  maxWidth?: string;
  className?: string;
  onClose?: () => void;
}

export interface ConfirmDialogOptions {
  title?: string;
  message: React.ReactNode;
  confirmText?: string;
  confirmClass?: string;
  confirmStyle?: React.CSSProperties;
  icon?: IconName;
  iconColor?: string;
  showDoNotAskAgain?: boolean;
  doNotAskAgainKey?: string | null;
  onConfirm?: () => void;
}

interface ActiveConfirmState extends ConfirmDialogOptions {
  resolvedKey: string | null;
}

interface UiFeedbackContextValue {
  showToast: (
    message: string,
    type?: ToastType,
    duration?: number,
    action?: ToastAction | null,
  ) => void;
  openModal: (options: ModalOptions) => void;
  closeModal: () => void;
  confirmDialog: (options: ConfirmDialogOptions) => void;
  resetConfirmPreferences: () => void;
}

const SKIP_CONFIRM_PREFIX = "qrew_skip_confirm_";

/** Resolves the `localStorage` preference key for "Do not ask again" confirmations. */
export function resolveConfirmKey(
  title?: string,
  doNotAskAgainKey?: string | null,
): string | null {
  if (doNotAskAgainKey) return doNotAskAgainKey;
  if (!title) return null;
  return `${SKIP_CONFIRM_PREFIX}${title.toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
}

/** Maps legacy button class hints (`"btn-danger"`, etc.) to `ConfirmDialog` variants. */
export function resolveConfirmVariant(confirmClass?: string): ConfirmDialogVariant {
  if (!confirmClass) return "danger";
  return confirmClass.includes("danger") ? "danger" : "default";
}

/** Normalizes modal size options with `"md"` fallback. */
export function resolveModalSize(size?: ModalOptions["size"]): ModalSize {
  if (size === "sm" || size === "md" || size === "lg" || size === "xl") {
    return size;
  }
  return "md";
}

/** Safely reads whether a confirmation preference key is set to skip future prompts. */
export function readSkipConfirmFlag(key: string | null): boolean {
  if (!key || typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
}

/** Safely persists a `"true"` skip preference for future confirmations. */
export function writeSkipConfirmFlag(key: string | null): void {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, "true");
  } catch {
    // Storage may be unavailable in restricted contexts; continue silently.
  }
}

const UiFeedbackContext = createContext<UiFeedbackContextValue | null>(null);

export function UiFeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [modal, setModal] = useState<ModalOptions | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<ActiveConfirmState | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmDontAsk, setConfirmDontAsk] = useState(false);

  const timersRef = useRef<number[]>([]);
  const modalOnCloseRef = useRef<(() => void) | undefined>(undefined);
  const didNotifyCloseRef = useRef(false);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    if (!didNotifyCloseRef.current) {
      didNotifyCloseRef.current = true;
      modalOnCloseRef.current?.();
    }
  }, []);

  const openModal = useCallback((options: ModalOptions) => {
    modalOnCloseRef.current = options.onClose;
    didNotifyCloseRef.current = false;
    setModal(options);
    setModalOpen(true);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = "success",
      duration = 3200,
      action: ToastAction | null = null,
    ) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type, action }]);

      const fadeTimer = window.setTimeout(() => {
        setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
        const removeTimer = window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 200);
        timersRef.current.push(removeTimer);
      }, duration);
      timersRef.current.push(fadeTimer);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const confirmDialog = useCallback((options: ConfirmDialogOptions) => {
    const title = options.title ?? "Confirm Action";
    const resolvedKey = resolveConfirmKey(title, options.doNotAskAgainKey ?? null);

    if (readSkipConfirmFlag(resolvedKey)) {
      options.onConfirm?.();
      return;
    }

    setConfirmDontAsk(false);
    setConfirmState({
      ...options,
      title,
      resolvedKey,
    });
    setConfirmOpen(true);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmOpen(false);
  }, []);

  const handleConfirmAccepted = useCallback(() => {
    if (!confirmState) return;
    if (confirmDontAsk) {
      writeSkipConfirmFlag(confirmState.resolvedKey);
    }
    const callback = confirmState.onConfirm;
    setConfirmOpen(false);
    callback?.();
  }, [confirmState, confirmDontAsk]);

  const resetConfirmPreferences = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      Object.keys(window.localStorage).forEach((k) => {
        if (k.startsWith(SKIP_CONFIRM_PREFIX)) {
          window.localStorage.removeItem(k);
        }
      });
    } catch {
      // Ignore storage failures cleanly.
    }
  }, []);

  const value = useMemo<UiFeedbackContextValue>(
    () => ({
      showToast,
      openModal,
      closeModal,
      confirmDialog,
      resetConfirmPreferences,
    }),
    [showToast, openModal, closeModal, confirmDialog, resetConfirmPreferences],
  );

  const hasCustomContent = Boolean(modal?.content);
  const modalClassName = [modal?.containerClassName, modal?.className].filter(Boolean).join(" ");

  return (
    <UiFeedbackContext.Provider value={value}>
      {children}

      {toasts.length > 0 ? (
        <div id="toast-container" className="toast-container">
          {toasts.map((t) => {
            const iconName: IconName =
              t.type === "danger" || t.type === "warning"
                ? "alert"
                : t.type === "info"
                  ? "info"
                  : "check";
            return (
              <div
                key={t.id}
                className={`toast toast-${t.type}${t.leaving ? " qrew-toast-leaving" : ""}`}
              >
                <span className="qrew-toast-icon" aria-hidden="true">
                  <QrewIcon name={iconName} />
                </span>
                <span>{t.message}</span>
                {t.action?.label ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="qrew-toast-action"
                    onClick={(e) => {
                      e.stopPropagation();
                      t.action?.onClick();
                      dismissToast(t.id);
                    }}
                  >
                    {t.action.label}
                  </Button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <Modal
        open={modalOpen && Boolean(modal)}
        onClose={closeModal}
        title={modal?.title ?? ""}
        size={resolveModalSize(modal?.size)}
        maxWidth={modal?.maxWidth}
        bareBody={hasCustomContent}
        className={modalClassName}
        footer={hasCustomContent ? undefined : modal?.footer}
      >
        {hasCustomContent ? modal?.content : modal?.body}
      </Modal>

      <ConfirmDialog
        open={confirmOpen && Boolean(confirmState)}
        onClose={closeConfirm}
        onConfirm={handleConfirmAccepted}
        title={confirmState?.title ?? "Confirm Action"}
        description={confirmState?.message ?? ""}
        confirmLabel={confirmState?.confirmText ?? "Confirm"}
        variant={resolveConfirmVariant(confirmState?.confirmClass)}
        icon={confirmState?.icon ?? "alert"}
        doNotAskAgain={
          confirmState?.showDoNotAskAgain !== false
            ? {
                label: "Do not ask again",
                checked: confirmDontAsk,
                onChange: setConfirmDontAsk,
              }
            : undefined
        }
      />
    </UiFeedbackContext.Provider>
  );
}

export function useUiFeedback(): UiFeedbackContextValue {
  const ctx = useContext(UiFeedbackContext);
  if (!ctx) {
    throw new Error("useUiFeedback must be used inside UiFeedbackProvider.");
  }
  return ctx;
}
