import { controlHandlers } from "./controls";
import { platformTenantHandlers } from "./platform-tenants";

/** Order matters: the delay / error-injection handler must stay first. */
export const handlers = [...controlHandlers, ...platformTenantHandlers];
