import { platformTenantsApi } from "./platform-tenants";
import { subscriptionPlansApi } from "./subscription-plans";
import { workflowsApi } from "./workflows";

/** Typed endpoint functions, grouped the way the `/api/v1` paths are. */
export const api = {
  platform: {
    tenants: platformTenantsApi,
    subscriptionPlans: subscriptionPlansApi,
  },
  offices: {
    workflows: workflowsApi,
  },
};
