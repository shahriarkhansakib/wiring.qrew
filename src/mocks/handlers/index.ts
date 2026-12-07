import { controlHandlers } from "./controls";
import { notFoundHandlers } from "./not-found";
import { platformTenantHandlers } from "./platform-tenants";
import { subscriptionPlanHandlers } from "./subscription-plans";

/**
 * Order matters: the delay / error-injection handler stays first and the 404 catch-all
 * stays last.
 */
export const handlers = [
  ...controlHandlers,
  ...platformTenantHandlers,
  ...subscriptionPlanHandlers,
  ...notFoundHandlers,
];
