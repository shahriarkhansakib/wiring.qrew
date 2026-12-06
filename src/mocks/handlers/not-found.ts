import { http } from "msw";
import { errorResponse } from "../http";

/**
 * Must stay last: any /api/v1 route no handler answered gets qrew1's 404 envelope, instead of
 * falling through to Next.js and surfacing as an HTML page (INVALID_RESPONSE).
 */
export const notFoundHandlers = [
  http.all("*/api/v1/*", ({ request }) =>
    errorResponse(
      404,
      "ROUTE_NOT_FOUND",
      `No mock handler for ${request.method} ${new URL(request.url).pathname}`
    )
  ),
];
