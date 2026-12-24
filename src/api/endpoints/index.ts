import { accountApi } from "./account";
import { authApi } from "./auth";
import { commerceAnalyticsApi } from "./commerce-analytics";
import { commerceCustomersApi } from "./commerce-customers";
import { commerceOrdersApi } from "./commerce-orders";
import { commerceProductImagesApi } from "./commerce-product-images";
import { commerceProductsApi } from "./commerce-products";
import { commerceStockApi } from "./commerce-stock";
import { financesApi } from "./finances";
import { invoicesApi } from "./invoices";
import { landingApi } from "./landing";
import { memberApi } from "./member";
import { moduleConfigApi } from "./module-config";
import { officeAdminSettingsApi } from "./office-admin-settings";
import { officeConfigApi } from "./office-config";
import { officeEcommerceApi } from "./office-ecommerce";
import { officeFilesApi } from "./office-files";
import { expenseReceiptsApi } from "./expense-receipts";
import { officeFinancialsApi } from "./office-financials";
import { officeInvoiceTemplatesApi } from "./office-invoice-templates";
import { officeModulesApi } from "./office-modules";
import { officeRecordsApi } from "./office-records";
import { officeRolesApi } from "./office-roles";
import { officeSettingsApi } from "./office-settings";
import { opsFilesApi } from "./ops-files";
import { permissionCatalogApi } from "./permission-catalog";
import { platformAccessApi } from "./platform-access";
import { platformDomainsApi } from "./platform-domains";
import { platformModulesApi } from "./platform-modules";
import { platformSettingsApi } from "./platform-settings";
import { platformTenantsApi } from "./platform-tenants";
import { profileApi } from "./profile";
import { subscriptionPlansApi } from "./subscription-plans";
import { tenantRolesApi } from "./tenant-roles";
import { tenantSettingsApi } from "./tenant-settings";
import { tenantWorkspaceApi } from "./tenant-workspace";
import { themePackagesApi } from "./theme-packages";
import { workflowsApi } from "./workflows";

/** Typed endpoint functions, grouped the way the `/api/v1` paths are. */
export const api = {
  auth: authApi,
  invoices: invoicesApi,
  account: accountApi,
  commerce: {
    ...commerceAnalyticsApi,
    ...commerceProductsApi,
    ...commerceProductImagesApi,
    ...commerceCustomersApi,
    ...commerceStockApi,
    ...commerceOrdersApi,
  },
  finances: financesApi,
  platform: {
    tenants: platformTenantsApi,
    domains: platformDomainsApi,
    modules: platformModulesApi,
    subscriptionPlans: subscriptionPlansApi,
  },
  office: {
    adminSettings: officeAdminSettingsApi,
    config: officeConfigApi,
    ecommerce: officeEcommerceApi,
    invoiceTemplates: officeInvoiceTemplatesApi,
    modules: officeModulesApi,
    roles: officeRolesApi,
    settings: officeSettingsApi,
    files: officeFilesApi,
    ...officeFinancialsApi,
    receipts: expenseReceiptsApi,
    ...officeRecordsApi,
  },
  opsFiles: opsFilesApi,
  offices: {
    workflows: workflowsApi,
  },
  superAdmin: {
    platformAccess: platformAccessApi,
    platformSettings: platformSettingsApi,
    themePackages: themePackagesApi,
  },
  permissionCatalog: permissionCatalogApi,
  member: memberApi,
  moduleConfig: moduleConfigApi,
  landing: landingApi,
  profile: profileApi,
  tenant: {
    roles: tenantRolesApi,
    settings: tenantSettingsApi,
    workspace: tenantWorkspaceApi,
  },
};
