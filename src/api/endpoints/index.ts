import { accountApi } from "./account";
import { authApi } from "./auth";
import { landingApi } from "./landing";
import { memberApi } from "./member";
import { officeConfigApi } from "./office-config";
import { officeEcommerceApi } from "./office-ecommerce";
import { officeFilesApi } from "./office-files";
import { officeFinancialsApi } from "./office-financials";
import { officeRecordsApi } from "./office-records";
import { officeSettingsApi } from "./office-settings";
import { platformTenantsApi } from "./platform-tenants";
import { subscriptionPlansApi } from "./subscription-plans";
import { themePackagesApi } from "./theme-packages";
import { workflowsApi } from "./workflows";

/** Typed endpoint functions, grouped the way the `/api/v1` paths are. */
export const api = {
  auth: authApi,
  account: accountApi,
  platform: {
    tenants: platformTenantsApi,
    subscriptionPlans: subscriptionPlansApi,
  },
  office: {
    config: officeConfigApi,
    ecommerce: officeEcommerceApi,
    settings: officeSettingsApi,
    files: officeFilesApi,
    ...officeFinancialsApi,
    ...officeRecordsApi,
  },
  offices: {
    workflows: workflowsApi,
  },
  superAdmin: {
    themePackages: themePackagesApi,
  },
  member: memberApi,
  landing: landingApi,
};
