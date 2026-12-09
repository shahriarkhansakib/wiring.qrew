import { ACCESS_SEED } from "./seed/access";
import { BILLING_SEED } from "./seed/billing";
import { INVOICE_TEMPLATES_SEED } from "./seed/invoice-templates";
import { OFFICE_CONFIG_SEED } from "./seed/office-config";
import { ORGANISATION_SEED } from "./seed/organisation";
import { TENANCY_SEED } from "./seed/tenancy";
import type { PlatformStateData } from "./types";

export { DETAILS_MODAL_DATA, INITIAL_EXPENSES } from "./seed/ui-showcase";

export const STORAGE_KEY = "qrew_platform_state_v6";

export const DEFAULT_DATA: PlatformStateData = {
  ...TENANCY_SEED,
  ...ORGANISATION_SEED,
  officeConfigs: OFFICE_CONFIG_SEED.officeConfigs,
  ...ACCESS_SEED,
  operationalFiles: OFFICE_CONFIG_SEED.operationalFiles,
  premadeDeliverables: OFFICE_CONFIG_SEED.premadeDeliverables,
  invoiceTemplates: INVOICE_TEMPLATES_SEED,
  subscriptionPlans: BILLING_SEED,
};
