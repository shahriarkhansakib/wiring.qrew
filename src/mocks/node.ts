import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/** The same handlers for Vitest (Node). Tests pair it with `setMockDb()` and `setApiBaseUrl()`. */
export const server = setupServer(...handlers);
