import { accountApi } from "./account";
import { officeConfigApi } from "./office-config";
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
  account: accountApi,
  platform: {
    tenants: platformTenantsApi,
    subscriptionPlans: subscriptionPlansApi,
  },
  office: {
    config: officeConfigApi,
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
};
