import type { SubscriptionPlanListQuery } from "@/contracts";

/**
 * Every TanStack Query key in the app. Keys are arrays that start with the resource path,
 * so `invalidateQueries({ queryKey: queryKeys.platform.all })` refreshes all platform data.
 */
export const queryKeys = {
  platform: {
    all: ["platform"] as const,
    tenants: {
      all: ["platform", "tenants"] as const,
      list: () => ["platform", "tenants", "list"] as const,
      offices: (tenantId: string) => ["platform", "tenants", tenantId, "offices"] as const,
    },
    subscriptionPlans: {
      all: ["platform", "subscription-plans"] as const,
      list: (query: SubscriptionPlanListQuery = {}) =>
        ["platform", "subscription-plans", "list", query] as const,
      tenants: (planId: string, query: SubscriptionPlanListQuery = {}) =>
        ["platform", "subscription-plans", planId, "tenants", query] as const,
    },
  },
  offices: {
    workflows: (officeId: string) => ["offices", officeId, "workflows"] as const,
  },
};
