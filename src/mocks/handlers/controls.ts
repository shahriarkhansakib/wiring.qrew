import { delay, http } from "msw";
import { errorResponse } from "../http";
import { currentMockControls, takeInjectedError } from "../inject";

/**
 * Runs first for every /api/v1 request: applies `mock_delay`, then `mock_error`. Returning
 * nothing hands the request on to the endpoint handler.
 */
export const controlHandlers = [
  http.all("*/api/v1/*", async ({ request }) => {
    const controls = currentMockControls();
    if (controls.delayMs > 0) await delay(controls.delayMs);
    const status = takeInjectedError(controls, new URL(request.url).pathname);
    if (status !== null) return errorResponse(status);
    return undefined;
  }),
];
