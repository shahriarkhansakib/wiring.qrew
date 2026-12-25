import { accessHandlers } from "./access";
import { accountHandlers } from "./account";
import { authHandlers } from "./auth";
import { authRecoveryHandlers } from "./auth-recovery";
import { commerceAnalyticsHandlers } from "./commerce-analytics";
import { commerceCustomerHandlers } from "./commerce-customers";
import { commerceFieldDefinitionHandlers } from "./commerce-field-definitions";
import { commerceOrderHandlers } from "./commerce-orders";
import { commerceProductImageHandlers } from "./commerce-product-images";
import { commerceProductHandlers } from "./commerce-products";
import { commerceStockHandlers } from "./commerce-stock";
import { controlHandlers } from "./controls";
import { expenseReceiptHandlers } from "./expense-receipts";
import { financesHandlers } from "./finances";
import { invoiceHandlers } from "./invoices";
import { landingHandlers } from "./landing";
import { memberHandlers } from "./member";
import { moduleConfigHandlers } from "./module-config";
import { notFoundHandlers } from "./not-found";
import { officeInvitationHandlers } from "./office-invitations";
import { officeMembershipHandlers } from "./office-membership";
import { officeConfigHandlers } from "./office-config";
import { officeEcommerceHandlers } from "./office-ecommerce";
import { officeFileHandlers } from "./office-files";
import { officeFinancialHandlers } from "./office-financials";
import { officeInvoiceTemplateHandlers } from "./office-invoice-templates";
import { officeModuleHandlers } from "./office-modules";
import { officeOwnershipHandlers } from "./office-ownership";
import { officeRecordHandlers } from "./office-records";
import { officeRequisitionHandlers } from "./office-requisitions";
import { officeRoleHandlers } from "./office-roles";
import { officeSettingsHandlers } from "./office-settings";
import { opsFileHandlers } from "./ops-files";
import { opsFileLinkedHandlers } from "./ops-file-linked";
import { opsFileWorkflowHandlers } from "./ops-file-workflow";
import { officeAdminSettingsHandlers } from "./office-admin-settings";
import { platformAccessHandlers } from "./platform-access";
import { platformDomainHandlers } from "./platform-domains";
import { platformModuleHandlers } from "./platform-modules";
import { platformOfficeSetupHandlers } from "./platform-office-setup";
import { permissionCatalogHandlers } from "./permission-catalog";
import { platformSettingsHandlers } from "./platform-settings";
import { platformTenantHandlers } from "./platform-tenants";
import { profileHandlers } from "./profile";
import { subscriptionPlanHandlers } from "./subscription-plans";
import { summaryHandlers } from "./summaries";
import { tenantMemberHandlers } from "./tenant-members";
import { tenantOfficeHandlers } from "./tenant-offices";
import { tenantRoleHandlers } from "./tenant-roles";
import { tenantSettingsHandlers } from "./tenant-settings";
import { themePackageHandlers } from "./theme-packages";
import { workflowHandlers } from "./workflows";

/**
 * Order matters: the delay / error-injection handler stays first, then the office membership
 * guard, and the 404 catch-all stays last.
 */
export const handlers = [
  ...controlHandlers,
  ...officeMembershipHandlers,
  ...authHandlers,
  ...authRecoveryHandlers,
  ...accountHandlers,
  ...accessHandlers,
  ...platformTenantHandlers,
  ...platformDomainHandlers,
  ...platformModuleHandlers,
  ...platformOfficeSetupHandlers,
  ...summaryHandlers,
  ...subscriptionPlanHandlers,
  ...officeFileHandlers,
  ...opsFileHandlers,
  ...opsFileLinkedHandlers,
  ...opsFileWorkflowHandlers,
  ...officeRequisitionHandlers,
  ...officeFinancialHandlers,
  ...expenseReceiptHandlers,
  ...financesHandlers,
  ...invoiceHandlers,
  ...officeRecordHandlers,
  ...officeRoleHandlers,
  ...officeSettingsHandlers,
  ...officeAdminSettingsHandlers,
  ...officeConfigHandlers,
  ...officeInvoiceTemplateHandlers,
  ...officeModuleHandlers,
  ...moduleConfigHandlers,
  ...officeEcommerceHandlers,
  ...commerceFieldDefinitionHandlers,
  ...commerceProductHandlers,
  ...commerceProductImageHandlers,
  ...commerceCustomerHandlers,
  ...commerceStockHandlers,
  ...commerceOrderHandlers,
  ...commerceAnalyticsHandlers,
  ...workflowHandlers,
  ...platformAccessHandlers,
  ...permissionCatalogHandlers,
  ...platformSettingsHandlers,
  ...themePackageHandlers,
  ...memberHandlers,
  ...landingHandlers,
  ...profileHandlers,
  ...tenantOfficeHandlers,
  ...officeOwnershipHandlers,
  ...officeInvitationHandlers,
  ...tenantMemberHandlers,
  ...tenantRoleHandlers,
  ...tenantSettingsHandlers,
  ...notFoundHandlers,
];
