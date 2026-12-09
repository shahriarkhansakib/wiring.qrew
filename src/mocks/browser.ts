import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";

const worker = setupWorker(...handlers);

/**
 * Registers `public/mockServiceWorker.js` and resolves once it intercepts requests.
 * Called only through `ensureMockReady()` in `src/api/mock-ready.ts`.
 */
export async function startMockWorker(basePath: string): Promise<void> {
  await worker.start({
    serviceWorker: { url: `${basePath}/mockServiceWorker.js` },
    onUnhandledRequest: "bypass",
    quiet: true,
  });
}
