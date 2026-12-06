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
  },
};
