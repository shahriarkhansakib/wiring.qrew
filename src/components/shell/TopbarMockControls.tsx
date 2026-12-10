"use client";

import React, { Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { API_MODE } from "@/api/config";
import { Button, QrewIcon } from "@/components/ui";
import { resetInjectedErrorCount } from "@/mocks/inject";
import {
  clearAllMockParamsHref,
  getTopbarMockState,
  MOCK_ERROR_OPTIONS,
  setMockErrorHref,
  toggleMockDelayHref,
  toggleMockEmptyHref,
  type MockErrorPreset,
} from "./topbar-mock-controls";
import styles from "./TopbarMockControls.module.css";

type PopoverKind = "error" | "mobile";

function ErrorPresetItems({
  activePreset,
  idPrefix,
  itemRole,
  onSelect,
}: {
  activePreset: MockErrorPreset | null;
  idPrefix: string;
  itemRole: "menuitemradio" | "button";
  onSelect: (preset: MockErrorPreset) => void;
}) {
  return MOCK_ERROR_OPTIONS.map((option) => {
    const selected = activePreset === option.id;
    const roleProps =
      itemRole === "menuitemradio"
        ? { role: "menuitemradio" as const, "aria-checked": selected }
        : { "aria-pressed": selected };
    return (
      <Button
        key={option.id}
        variant="ghost"
        size="sm"
        id={`${idPrefix}-${option.id}`}
        className={`${styles.popoverItem}${
          selected ? ` ${styles.popoverItemDangerSelected}` : ""
        }`}
        onClick={() => onSelect(option.id)}
        {...roleProps}
      >
        <span>{option.label}</span>
        {selected ? (
          <QrewIcon name="check" size={13} />
        ) : (
          <span className={styles.popoverItemMeta}>{option.badge}</span>
        )}
      </Button>
    );
  });
}

function TopbarMockControlsInner() {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const searchString = searchParams.toString();
  const state = getTopbarMockState(searchString);

  const [openPopover, setOpenPopover] = useState<{
    kind: PopoverKind;
    path: string;
  } | null>(null);

  const pendingInvalidateRef = useRef(false);
  const errorWrapRef = useRef<HTMLDivElement | null>(null);
  const mobileWrapRef = useRef<HTMLDivElement | null>(null);
  const errorTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  const errorMenuId = useId();
  const mobileMenuId = useId();

  const errorOpen = openPopover?.kind === "error" && openPopover.path === pathname;
  const mobileOpen = openPopover?.kind === "mobile" && openPopover.path === pathname;

  useEffect(() => {
    if (!pendingInvalidateRef.current) return;
    pendingInvalidateRef.current = false;
    resetInjectedErrorCount();
    void queryClient.invalidateQueries();
  }, [searchString, queryClient]);

  const closePopover = useCallback((restoreFocusTo?: PopoverKind) => {
    setOpenPopover(null);
    if (restoreFocusTo === "error") {
      errorTriggerRef.current?.focus();
    } else if (restoreFocusTo === "mobile") {
      mobileTriggerRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!errorOpen && !mobileOpen) return;

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) {
        setOpenPopover(null);
        return;
      }
      const inError = Boolean(errorWrapRef.current?.contains(target));
      const inMobile = Boolean(mobileWrapRef.current?.contains(target));
      if (!inError && !inMobile) {
        setOpenPopover(null);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closePopover(openPopover?.kind);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [errorOpen, mobileOpen, openPopover?.kind, closePopover]);

  const applyHref = useCallback(
    (nextHref: string) => {
      const currentHref = searchString ? `${pathname}?${searchString}` : pathname;
      if (nextHref === currentHref) {
        resetInjectedErrorCount();
        void queryClient.invalidateQueries();
        return;
      }
      pendingInvalidateRef.current = true;
      router.replace(nextHref, { scroll: false });
    },
    [pathname, queryClient, router, searchString]
  );

  const handleToggleDelay = () => applyHref(toggleMockDelayHref(pathname, searchString));
  const handleToggleEmpty = () => applyHref(toggleMockEmptyHref(pathname, searchString));

  const handleSelectError = (preset: MockErrorPreset, closeAfter: boolean) => {
    const nextPreset = state.errorPreset === preset ? null : preset;
    applyHref(setMockErrorHref(pathname, searchString, nextPreset));
    if (closeAfter) closePopover("error");
  };

  const handleClearError = () => {
    applyHref(setMockErrorHref(pathname, searchString, null));
    closePopover("error");
  };

  const handleResetAll = () => {
    applyHref(clearAllMockParamsHref(pathname, searchString));
    closePopover("mobile");
  };

  const delayClass = `${styles.mockPill}${state.delayActive ? ` ${styles.mockPillActive}` : ""}`;
  const errorClass = `${styles.mockPill}${state.errorActive ? ` ${styles.mockPillDanger}` : ""}`;
  const emptyClass = `${styles.mockPill}${state.emptyActive ? ` ${styles.mockPillActive}` : ""}`;
  const mobileClass = `${styles.mockPill}${
    state.errorActive
      ? ` ${styles.mockPillDanger}`
      : state.activeCount > 0
        ? ` ${styles.mockPillActive}`
        : ""
  }`;

  return (
    <div className={styles.mockControlsRoot}>
      <div className={styles.desktopControls} role="group" aria-label="Mock API controls">
        <Button
          variant="ghost"
          size="sm"
          id="topbar-mock-delay"
          className={delayClass}
          aria-pressed={state.delayActive}
          aria-label={
            state.delayActive
              ? `Disable ${state.controls.delayMs}ms mock delay`
              : "Enable 1.5s mock delay"
          }
          title="Toggle 1.5s mock API delay (?mock_delay=1500)"
          onClick={handleToggleDelay}
        >
          <QrewIcon name="audit" size={13} />
          <span>{state.delayActive ? `Delay ${state.controls.delayMs}ms` : "Delay"}</span>
        </Button>

        <div className={styles.errorTriggerWrap} ref={errorWrapRef}>
          <Button
            ref={errorTriggerRef}
            variant="ghost"
            size="sm"
            id="topbar-mock-error"
            className={errorClass}
            aria-haspopup="menu"
            aria-expanded={errorOpen}
            aria-controls={errorOpen ? errorMenuId : undefined}
            aria-label={
              state.errorBadgeLabel
                ? `Mock error active: ${state.errorBadgeLabel}`
                : "Configure mock API error"
            }
            title="Inject mock API error (?mock_error=...)"
            onClick={() =>
              setOpenPopover((prev) =>
                prev?.kind === "error" && prev.path === pathname
                  ? null
                  : { kind: "error", path: pathname }
              )
            }
          >
            <QrewIcon name="alert" size={13} />
            <span>{state.errorBadgeLabel ? `Error ${state.errorBadgeLabel}` : "Error"}</span>
            <QrewIcon name="chevronDown" size={12} />
          </Button>

          {errorOpen ? (
            <div
              id={errorMenuId}
              role="menu"
              aria-label="Mock API error presets"
              className={styles.popover}
            >
              <div className={styles.popoverHeader} role="presentation">
                Inject API Error
              </div>
              <ErrorPresetItems
                activePreset={state.errorPreset}
                idPrefix="topbar-mock-error"
                itemRole="menuitemradio"
                onSelect={(preset) => handleSelectError(preset, true)}
              />

              <div className={styles.popoverDivider} role="separator" />

              <Button
                variant="ghost"
                size="sm"
                role="menuitem"
                id="topbar-mock-error-clear"
                className={`${styles.popoverItem} ${styles.popoverItemClear}`}
                disabled={!state.errorActive}
                onClick={handleClearError}
              >
                <span>Clear error</span>
                <QrewIcon name="close" size={13} />
              </Button>
            </div>
          ) : null}
        </div>

        <Button
          variant="ghost"
          size="sm"
          id="topbar-mock-empty"
          className={emptyClass}
          aria-pressed={state.emptyActive}
          aria-label={
            state.emptyActive ? "Disable empty list mock state" : "Enable empty list mock state"
          }
          title="Toggle empty list mock state (?mock_empty=1)"
          onClick={handleToggleEmpty}
        >
          <QrewIcon name="table" size={13} />
          <span>Empty</span>
        </Button>
      </div>

      <div className={styles.mobileControls} ref={mobileWrapRef}>
        <Button
          ref={mobileTriggerRef}
          variant="ghost"
          size="sm"
          id="topbar-mock-mobile-trigger"
          className={mobileClass}
          aria-haspopup="dialog"
          aria-expanded={mobileOpen}
          aria-controls={mobileOpen ? mobileMenuId : undefined}
          aria-label={
            state.activeCount > 0
              ? `Mock API controls (${state.activeCount} active)`
              : "Mock API controls"
          }
          title="Mock API controls"
          onClick={() =>
            setOpenPopover((prev) =>
              prev?.kind === "mobile" && prev.path === pathname
                ? null
                : { kind: "mobile", path: pathname }
            )
          }
        >
          <span>Mock</span>
          {state.activeCount > 0 ? (
            <span className={styles.countBadge}>{state.activeCount}</span>
          ) : (
            <QrewIcon name="chevronDown" size={12} />
          )}
        </Button>

        {mobileOpen ? (
          <div
            id={mobileMenuId}
            role="dialog"
            aria-label="Mock API controls"
            className={`${styles.popover} ${styles.mobilePopover}`}
          >
            <div className={styles.popoverHeader}>Mock State</div>

            {[
              { id: "delay" as const, label: "Delay (1.5s)", active: state.delayActive },
              { id: "empty" as const, label: "Empty list", active: state.emptyActive },
            ].map((item) => (
              <Button
                key={item.id}
                variant="ghost"
                size="sm"
                id={`topbar-mock-mobile-${item.id}`}
                aria-pressed={item.active}
                className={`${styles.popoverItem}${
                  item.active ? ` ${styles.popoverItemSelected}` : ""
                }`}
                onClick={item.id === "delay" ? handleToggleDelay : handleToggleEmpty}
              >
                <span>{item.label}</span>
                {item.active ? (
                  <QrewIcon name="check" size={13} />
                ) : (
                  <span className={styles.popoverItemMeta}>off</span>
                )}
              </Button>
            ))}

            <div className={styles.popoverDivider} role="separator" />
            <div className={styles.popoverHeader}>Inject Error</div>

            <ErrorPresetItems
              activePreset={state.errorPreset}
              idPrefix="topbar-mock-mobile-error"
              itemRole="button"
              onSelect={(preset) => handleSelectError(preset, false)}
            />

            {state.activeCount > 0 ? (
              <>
                <div className={styles.popoverDivider} role="separator" />
                <Button
                  variant="ghost"
                  size="sm"
                  id="topbar-mock-mobile-reset"
                  className={`${styles.popoverItem} ${styles.popoverItemClear}`}
                  onClick={handleResetAll}
                >
                  <span>Reset all</span>
                  <QrewIcon name="reset" size={13} />
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function TopbarMockControls() {
  if (API_MODE !== "mock") {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <TopbarMockControlsInner />
    </Suspense>
  );
}
