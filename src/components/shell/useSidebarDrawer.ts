"use client";

import { useCallback, useEffect, useState } from "react";
import { MEDIA_QUERIES } from "@/lib/breakpoints";

/** Below 1024px the sidebar is a drawer; from there up it is always on screen. */
export function isSidebarDrawer(): boolean {
  return typeof window !== "undefined" && !window.matchMedia(MEDIA_QUERIES.desktop).matches;
}

/**
 * Open state of the sidebar drawer. It belongs to one page, so going to another page closes it.
 * Escape and reaching desktop width close it too, and closing returns focus to the menu button.
 */
export function useSidebarDrawer(pathname: string) {
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const open = openedPath === pathname;

  const close = useCallback(() => setOpenedPath(null), []);
  const toggle = useCallback(() => {
    setOpenedPath((prev) => (prev === pathname ? null : pathname));
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    document.getElementById("sidebar-toggle-btn")?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      // An open dialog (such as "Switch to Office Admin") takes Escape first.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      close();
    };
    const desktop = window.matchMedia(MEDIA_QUERIES.desktop);
    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", close);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", close);
      document.getElementById("mobile-menu-btn")?.focus();
    };
  }, [open, close]);

  return { open, close, toggle };
}
