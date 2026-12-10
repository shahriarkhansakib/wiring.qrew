import { http, passthrough, type RequestHandler } from "msw";
import { setupWorker } from "msw/browser";
import { matchesPassthroughPrefix } from "@/api/config";
import { handlers } from "./handlers";

export function createHybridPassthroughHandlers(
  prefixes: readonly string[],
  basePath = ""
): RequestHandler[] {
  if (prefixes.length === 0) return [];
  return [
    http.all("*", ({ request }) =>
      matchesPassthroughPrefix(new URL(request.url).pathname, prefixes, basePath)
        ? passthrough()
        : undefined
    ),
  ];
}

/**
 * Registers `public/mockServiceWorker.js` and resolves once it intercepts requests.
 * Called only through `ensureMockReady()` in `src/api/mock-ready.ts`.
 */
export async function startMockWorker(
  basePath: string,
  passthroughPrefixes: readonly string[] = []
): Promise<void> {
  const worker = setupWorker(
    ...createHybridPassthroughHandlers(passthroughPrefixes, basePath),
    ...handlers
  );
  await worker.start({
    serviceWorker: { url: `${basePath}/mockServiceWorker.js` },
    onUnhandledRequest: "bypass",
    quiet: true,
  });
}
