"use client";

import React, { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { API_MODE, createQueryClient, queryKeys } from "@/api";
import { subscribeToDataStore } from "./StoreProvider";

/**
 * TanStack Query for the `src/api` hooks. Renders children at once: in mock mode the first
 * API request waits for MSW (`ensureMockReady()` inside `apiFetch`), pages without API calls
 * never wait, and server rendering is unaffected.
 *
 * In mock mode the API reads the same DataStore as the unmigrated screens, so any DataStore
 * change (old-store modals, mock writes, another tab) invalidates the API queries here, in
 * one place.
 */
export function ApiProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(() => {
    if (API_MODE !== "mock") return undefined;
    return subscribeToDataStore(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    });
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
