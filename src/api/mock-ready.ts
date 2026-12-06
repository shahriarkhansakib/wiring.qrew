import { API_MODE, BASE_PATH } from "./config";

let readyPromise: Promise<void> | null = null;

/**
 * Resolves once the MSW worker intercepts `/api/v1` requests. `apiFetch` awaits it before
 * every request, so only pages that call the API wait for the worker; nothing else is gated.
 *
 * No-op in `http` mode and outside the browser (server rendering, Vitest with
 * `src/mocks/node.ts`). Memoized; a failed start is forgotten so the next call retries.
 */
export function ensureMockReady(): Promise<void> {
  if (API_MODE !== "mock" || typeof window === "undefined") {
    return Promise.resolve();
  }
  if (!readyPromise) {
    readyPromise = import("@/mocks/browser")
      .then(({ startMockWorker }) => startMockWorker(BASE_PATH))
      .catch((error: unknown) => {
        readyPromise = null;
        throw error;
      });
  }
  return readyPromise;
}
