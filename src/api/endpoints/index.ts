import { platformTenantsApi } from "./platform-tenants";

/** Typed endpoint functions, grouped the way the `/api/v1` paths are. */
export const api = {
  platform: {
    tenants: platformTenantsApi,
  },
};
