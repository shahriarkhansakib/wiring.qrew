"use client";

import React, { useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/api";
import { bindQueryCacheToDataStore } from "./api-store-sync";

/**
 * TanStack Query for the `src/api` hooks. Renders children at once: in mock mode the first
 * API request waits for MSW (`ensureMockReady()` inside `apiFetch`), pages without API calls
 * never wait, and server rendering is unaffected.
 *
 * In mock mode any DataStore change refreshes the platform API queries, in one place
 * (`bindQueryCacheToDataStore`), so old-store modals need no per-modal invalidation.
 */
export function ApiProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createQueryClient);

  useEffect(() => bindQueryCacheToDataStore(queryClient), [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
