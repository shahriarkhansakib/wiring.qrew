import { API_MODE, BASE_PATH, HTTP_PASSTHROUGH_PREFIXES } from "./config";

let readyPromise: Promise<void> | null = null;

/**
 * Resolves once the MSW worker intercepts `/api/v1` requests. `apiFetch` awaits it before
 * every request, so only pages that call the API wait for the worker; nothing else is gated.
 *
 * No-op in `http` mode and outside the browser (server rendering, Vitest with
 * `src/mocks/node.ts`). In `hybrid` mode, forwards `HTTP_PASSTHROUGH_PREFIXES` so matching
 * paths bypass MSW to the real backend. Memoized; a failed start is forgotten so the next call retries.
 */
export function ensureMockReady(): Promise<void> {
  // The literal env comparison is inlined at build time, so `http` builds drop the dynamic
  // `@/mocks/browser` import (MSW) from the bundle entirely. Keep both checks: the
  // `API_MODE === "http"` one is still needed for tests and runtime overrides (where the inlined
  // env value is not what `API_MODE` resolved to), so neither is a duplicate of the other.
  if (
    process.env.NEXT_PUBLIC_API_MODE === "http" ||
    API_MODE === "http" ||
    typeof window === "undefined"
  ) {
    return Promise.resolve();
  }
  if (!readyPromise) {
    const passthroughPrefixes = API_MODE === "hybrid" ? HTTP_PASSTHROUGH_PREFIXES : [];
    readyPromise = import("@/mocks/browser")
      .then(({ startMockWorker }) => startMockWorker(BASE_PATH, passthroughPrefixes))
      .catch((error: unknown) => {
        readyPromise = null;
        throw error;
      });
  }
  return readyPromise;
}
