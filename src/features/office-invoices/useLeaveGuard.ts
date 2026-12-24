"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { inAppDestination } from "./leave-guard";

/**
 * Asks before unsaved edits are left: the browser asks when the tab closes, and a link inside the
 * app waits for `go`. The browser's Back needs no question, because Next keeps the page's state.
 */
export function useLeaveGuard(active: boolean, onDiscard: () => void) {
  const router = useRouter();
  const [destination, setDestination] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link?.href) return;
      const next = inAppDestination(
        { href: link.href, target: link.target, download: link.hasAttribute("download") },
        window.location.href,
      );
      if (next === null) return;
      event.preventDefault();
      event.stopPropagation();
      setDestination(next);
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [active]);

  return {
    asking: destination !== null,
    stay: () => setDestination(null),
    go: () => {
      if (destination === null) return;
      setDestination(null);
      onDiscard();
      router.push(destination);
    },
  };
}
