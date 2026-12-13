"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * Reads the `?token=` reset token once, keeps it in state, and removes it from the address bar
 * (`history.replaceState`) so it does not stay in the URL, browser history or later referrers.
 * Other query params (such as `error`) are left in place.
 */
export function useCapturedResetToken(): { token: string; urlError: string } {
  const searchParams = useSearchParams();
  const [token] = useState(() => searchParams.get("token")?.trim() ?? "");
  const urlError = searchParams.get("error")?.trim() ?? "";

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("token")) return;
    url.searchParams.delete("token");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return { token, urlError };
}
