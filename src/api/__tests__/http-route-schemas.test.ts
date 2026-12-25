import { beforeEach, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import * as contracts from "@/contracts";
import { apiFetch } from "../client";
import { accountApi } from "../endpoints/account";
import { authApi } from "../endpoints/auth";
import { commerceAnalyticsApi } from "../endpoints/commerce-analytics";
import { commerceCustomersApi } from "../endpoints/commerce-customers";
import { commerceOrdersApi } from "../endpoints/commerce-orders";
import { commerceProductsApi } from "../endpoints/commerce-products";
import { commerceStockApi } from "../endpoints/commerce-stock";
import { expenseReceiptsApi } from "../endpoints/expense-receipts";
import { financesApi } from "../endpoints/finances";
import { invoicesApi } from "../endpoints/invoices";
import { moduleConfigApi } from "../endpoints/module-config";
import { officeFinancialsApi } from "../endpoints/office-financials";
import { officeModulesApi } from "../endpoints/office-modules";
import { officeRolesApi } from "../endpoints/office-roles";
import { officeSettingsApi } from "../endpoints/office-settings";
import { opsFilesApi } from "../endpoints/ops-files";
import { permissionCatalogApi } from "../endpoints/permission-catalog";
import { platformTenantsApi } from "../endpoints/platform-tenants";
import { officeSetupApi } from "../endpoints/office-setup";
import { platformModulesApi } from "../endpoints/platform-modules";
import { tenantRolesApi } from "../endpoints/tenant-roles";
import { tenantWorkspaceApi } from "../endpoints/tenant-workspace";

vi.mock("../client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../client")>()),
  apiFetch: vi.fn().mockResolvedValue(undefined),
}));

/**
 * The response schema Qrew declares for each route an allowed view calls, copied from Qrew's
 * `apps/api/src/modules/*\/http/*routes.ts`. A schema from `qrew1/` is not enough: it has to be
 * the one for that route (#179 parsed `my-offices` with another route's schema).
 */
type Expected =
  | { one: string }
  | { list: string }
  /** Qrew declares the object inline in the route: the top-level keys. */
  | { keys: string[] }
  | "no body";

const office = "/tenants/T/offices/O";
const commerce = `${office}/commerce`;
const deleted = { keys: ["deleted"] };
const memberRoles = { keys: ["membershipId", "customRoles"] };
const assignmentRoles = { keys: ["assignmentId", "customRoles"] };
const body = {} as never;

const ROUTES: readonly [api: object, fn: string, args: unknown[], route: string, Expected][] = [
  [accountApi, "getMe", [], "GET /me", { one: "SessionResponseDtoSchema" }],
  [accountApi, "getAccessSnapshot", [], "GET /me/access", { one: "AccessSnapshotDtoSchema" }],
  [accountApi, "listTenants", [], "GET /tenants", { list: "TenantWithRoleDtoSchema" }],
  [accountApi, "createTenant", [body], "POST /tenants", { one: "TenantWithRoleDtoSchema" }],
  [accountApi, "getPortalSummary", ["S"], "GET /t/S", { one: "TenantPortalSummaryDtoSchema" }],
  [accountApi, "listTenantAuditLogs", ["T"], "GET /tenants/T/audit-logs", { list: "AuditLogDtoSchema" }],

  [authApi, "getAccessContext", [], "GET /access-context", { one: "AccessContextDtoSchema" }],
  [authApi, "tenantSignIn", ["S", body], "POST /t/S/auth/login", { one: "TenantMemberLoginResponseDtoSchema" }],
  [authApi, "tenantVerifyTwoFactor", ["S", body], "POST /t/S/auth/two-factor", { one: "TenantPortalAccessContextDtoSchema" }],
  [authApi, "lookupPublicHost", ["H"], "GET /public/hosts/H", { one: "PublicHostDtoSchema" }],
  [authApi, "tenantSignOut", ["S"], "POST /t/S/auth/logout", "no body"],
  [authApi, "getTenantAccessSnapshot", ["S"], "GET /t/S/me/access", { one: "AccessSnapshotDtoSchema" }],
  [authApi, "getTenantAccessContext", ["S"], "GET /t/S/access-context", { one: "TenantPortalAccessContextDtoSchema" }],
  [authApi, "previewInvitation", ["S", "token"], "GET /t/S/invitations/preview", { one: "InvitationPreviewDtoSchema" }],
  [authApi, "acceptInvitation", ["S", body], "POST /t/S/invitations/accept", { one: "AcceptInvitationResponseDtoSchema" }],
  [authApi, "tenantForgotPassword", ["S", body], "POST /t/S/auth/forgot-password", { keys: ["accepted", "message"] }],
  [authApi, "tenantResetPassword", ["S", body], "POST /t/S/auth/reset-password", { keys: ["reset"] }],

  [platformTenantsApi, "summary", [], "GET /platform/summary", { one: "PlatformSummaryDtoSchema" }],
  [platformTenantsApi, "list", [], "GET /platform/tenants", { one: "PaginatedPlatformTenantsResponseSchema" }],
  [platformTenantsApi, "listOffices", ["T"], "GET /platform/tenants/T/offices", { one: "PaginatedPlatformTenantOfficesResponseSchema" }],
  [platformTenantsApi, "updateStatus", ["T", body], "PATCH /platform/tenants/T/status", { one: "TenantDtoSchema" }],

  [tenantWorkspaceApi, "getSummary", ["T"], "GET /tenants/T/summary", { one: "TenantSummaryDtoSchema" }],
  [tenantWorkspaceApi, "listOffices", ["T"], "GET /tenants/T/offices", { list: "OfficeWithOwnerDtoSchema" }],
  [tenantWorkspaceApi, "assignOfficeOwner", ["T", "O", body], `PUT ${office}/owner`, { one: "OfficeOwnershipResponseDtoSchema" }],
  [tenantWorkspaceApi, "transferOfficeOwnership", ["T", "O", body], `POST ${office}/ownership/transfer`, { one: "OfficeOwnershipResponseDtoSchema" }],
  [tenantWorkspaceApi, "listAssignableOfficeRoles", ["T", "O"], `GET ${office}/assignable-roles`, { list: "AssignableOfficeRoleDtoSchema" }],
  [tenantWorkspaceApi, "addMemberToOffice", ["T", "O", body], `POST ${office}/tenant-members`, { one: "OfficeAssignmentDtoSchema" }],
  [tenantWorkspaceApi, "listMyOffices", ["T"], "GET /tenants/T/my-offices", { list: "OfficeWithRoleDtoSchema" }],
  [tenantWorkspaceApi, "createOffice", ["T", body], "POST /tenants/T/offices", { one: "OfficeDtoSchema" }],
  [tenantWorkspaceApi, "updateOffice", ["T", "O", body], "PATCH /tenants/T/offices/O", { one: "OfficeDtoSchema" }],
  [tenantWorkspaceApi, "listMembers", ["T"], "GET /tenants/T/members", { list: "TenantMemberDtoSchema" }],
  [tenantWorkspaceApi, "listInvitations", ["T"], "GET /tenants/T/invitations", { list: "TenantInvitationDtoSchema" }],
  [tenantWorkspaceApi, "createInvitation", ["T", body], "POST /tenants/T/invitations", { one: "TenantInvitationDtoSchema" }],
  [tenantWorkspaceApi, "revokeInvitation", ["T", "I"], "DELETE /tenants/T/invitations/I", { keys: ["id", "status"] }],
  [tenantWorkspaceApi, "updateMemberStatus", ["T", "M", body], "PATCH /tenants/T/members/M/status", { keys: ["id", "status"] }],
  [tenantWorkspaceApi, "removeMember", ["T", "M"], "DELETE /tenants/T/members/M", { keys: ["id", "email", "deleted"] }],

  [permissionCatalogApi, "list", [], "GET /permissions", { list: "PermissionCatalogItemDtoSchema" }],
  [tenantRolesApi, "list", ["T"], "GET /tenants/T/roles", { list: "RoleDtoSchema" }],
  [tenantRolesApi, "create", ["T", body], "POST /tenants/T/roles", { one: "RoleDtoSchema" }],
  [tenantRolesApi, "update", ["T", "R", body], "PATCH /tenants/T/roles/R", { one: "RoleDtoSchema" }],
  [tenantRolesApi, "delete", ["T", "R"], "DELETE /tenants/T/roles/R", deleted],
  [tenantRolesApi, "updateMemberRole", ["T", "M", body], "PATCH /tenants/T/members/M/role", { keys: ["id", "roleId", "roleKey"] }],
  [tenantRolesApi, "attachMemberCustomRole", ["T", "M", body], "POST /tenants/T/members/M/custom-roles", memberRoles],
  [tenantRolesApi, "detachMemberCustomRole", ["T", "M", "R"], "DELETE /tenants/T/members/M/custom-roles/R", memberRoles],

  [officeRolesApi, "list", ["T", "O"], `GET ${office}/roles`, { list: "RoleDtoSchema" }],
  [officeRolesApi, "create", ["T", "O", body], `POST ${office}/roles`, { one: "RoleDtoSchema" }],
  [officeRolesApi, "update", ["T", "O", "R", body], `PATCH ${office}/roles/R`, { one: "RoleDtoSchema" }],
  [officeRolesApi, "delete", ["T", "O", "R"], `DELETE ${office}/roles/R`, deleted],
  [officeRolesApi, "listMembers", ["T", "O"], `GET ${office}/members`, { list: "OfficeAssignmentDtoSchema" }],
  [officeRolesApi, "assignMember", ["T", "O", body], `POST ${office}/members`, { one: "OfficeAssignmentDtoSchema" }],
  [officeRolesApi, "updateAssignment", ["T", "O", "A", body], `PATCH ${office}/members/A`, { one: "OfficeAssignmentDtoSchema" }],
  [officeRolesApi, "attachCustomRole", ["T", "O", "A", body], `POST ${office}/members/A/custom-roles`, assignmentRoles],
  [officeRolesApi, "detachCustomRole", ["T", "O", "A", "R"], `DELETE ${office}/members/A/custom-roles/R`, assignmentRoles],
  [officeRolesApi, "listInvitations", ["T", "O"], `GET ${office}/invitations`, { list: "TenantInvitationDtoSchema" }],
  [officeRolesApi, "createInvitation", ["T", "O", body], `POST ${office}/invitations`, { one: "TenantInvitationDtoSchema" }],
  [officeRolesApi, "revokeInvitation", ["T", "O", "I"], `DELETE ${office}/invitations/I`, { keys: ["id", "status"] }],

  [officeSettingsApi, "getCommerce", ["T", "O"], `GET ${commerce}/settings`, { one: "CommerceOfficeSettingsDtoSchema" }],
  [officeSettingsApi, "getPlatformCurrency", ["T", "O"], "GET /platform/tenants/T/offices/O/currency", { one: "CommerceOfficeSettingsDtoSchema" }],
  [officeSettingsApi, "updatePlatformCurrency", ["T", "O", body], "PUT /platform/tenants/T/offices/O/currency", { one: "CommerceOfficeSettingsDtoSchema" }],
  [officeModulesApi, "listOfficeModules", ["T", "O"], `GET ${office}/modules`, { one: "OfficeModulesDtoSchema" }],
  [platformModulesApi, "getTenantModules", ["T"], "GET /platform/tenants/T/modules", { one: "PlatformTenantModulesDtoSchema" }],
  [platformModulesApi, "updateTenantModules", ["T", body], "PUT /platform/tenants/T/modules", { one: "PlatformTenantModulesDtoSchema" }],
  [platformModulesApi, "getOfficeModules", ["T", "O"], "GET /platform/tenants/T/offices/O/modules", { one: "PlatformOfficeModulesDtoSchema" }],
  [platformModulesApi, "updateOfficeModules", ["T", "O", body], "PUT /platform/tenants/T/offices/O/modules", { one: "PlatformOfficeModulesDtoSchema" }],
  [moduleConfigApi, "getPlatformTenantLabels", ["T"], "GET /platform/tenants/T/labels", { one: "TenantLabelsDtoSchema" }],
  [moduleConfigApi, "updatePlatformTenantLabels", ["T", { expectedVersion: 0, labels: {} }], "PUT /platform/tenants/T/labels", { one: "TenantLabelsDtoSchema" }],
  [moduleConfigApi, "getTenantInterfaceLabels", ["T"], "GET /tenants/T/labels", { one: "TenantInterfaceLabelsDtoSchema" }],
  [moduleConfigApi, "getOfficeEffectiveLabels", ["T", "O"], `GET ${office}/labels`, { one: "EffectiveOfficeLabelsDtoSchema" }],
  [moduleConfigApi, "getOfficeModuleConfig", ["T", "O", "orders", "office"], `GET ${office}/modules/orders/config`, { one: "OfficeModuleConfigDtoSchema" }],
  [moduleConfigApi, "updateOfficeModuleConfig", ["T", "O", "orders", { expectedVersion: 0, config: {} }, "office"], `PUT ${office}/modules/orders/config`, { one: "OfficeModuleConfigDtoSchema" }],
  [moduleConfigApi, "listPlatformFieldDefinitions", ["T", "O"], "GET /platform/tenants/T/offices/O/field-definitions", { list: "FieldDefinitionDtoSchema" }],
  [moduleConfigApi, "createPlatformFieldDefinition", ["T", "O", { entity: "customer", key: "k", label: "K", type: "text" }], "POST /platform/tenants/T/offices/O/field-definitions", { one: "FieldDefinitionDtoSchema" }],
  [moduleConfigApi, "updatePlatformFieldDefinition", ["T", "O", "F", { label: "K2" }], "PATCH /platform/tenants/T/offices/O/field-definitions/F", { one: "FieldDefinitionDtoSchema" }],
  [moduleConfigApi, "retirePlatformFieldDefinition", ["T", "O", "F"], "POST /platform/tenants/T/offices/O/field-definitions/F/retire", { one: "FieldDefinitionDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "list", ["T", "O"], "GET /platform/tenants/T/offices/O/invoice-templates", { one: "InvoiceTemplateListDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "get", ["T", "O", "I"], "GET /platform/tenants/T/offices/O/invoice-templates/I", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "create", ["T", "O", body], "POST /platform/tenants/T/offices/O/invoice-templates", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "update", ["T", "O", "I", body], "PATCH /platform/tenants/T/offices/O/invoice-templates/I", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "saveDraft", ["T", "O", "I", body], "PUT /platform/tenants/T/offices/O/invoice-templates/I/draft", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "publish", ["T", "O", "I", body], "POST /platform/tenants/T/offices/O/invoice-templates/I/publish", { one: "InvoiceTemplateVersionDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "versions", ["T", "O", "I"], "GET /platform/tenants/T/offices/O/invoice-templates/I/versions", { one: "InvoiceTemplateVersionListDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "version", ["T", "O", "I", 1], "GET /platform/tenants/T/offices/O/invoice-templates/I/versions/1", { one: "InvoiceTemplateVersionDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "saveNumbering", ["T", "O", "I", body], "PUT /platform/tenants/T/offices/O/invoice-templates/I/numbering", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "previewNumbers", ["T", "O", "I"], "GET /platform/tenants/T/offices/O/invoice-templates/I/numbering/preview", { one: "InvoiceNumberPreviewDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "archive", ["T", "O", "I"], "POST /platform/tenants/T/offices/O/invoice-templates/I/archive", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.invoiceTemplates, "restore", ["T", "O", "I"], "POST /platform/tenants/T/offices/O/invoice-templates/I/restore", { one: "InvoiceTemplateDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "getWorkflow", ["T", "O"], "GET /platform/tenants/T/offices/O/modules/ops_files/workflow", { one: "FileWorkflowDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "createStage", ["T", "O", body], "POST /platform/tenants/T/offices/O/modules/ops_files/stages", { one: "FileStageDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "updateStage", ["T", "O", "S", body], "PATCH /platform/tenants/T/offices/O/modules/ops_files/stages/S", { one: "FileStageDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "reorderStages", ["T", "O", body], "PUT /platform/tenants/T/offices/O/modules/ops_files/stages/reorder", { list: "FileStageDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "retireStage", ["T", "O", "S"], "DELETE /platform/tenants/T/offices/O/modules/ops_files/stages/S", { one: "FileStageDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "replaceTransitions", ["T", "O", body], "PUT /platform/tenants/T/offices/O/modules/ops_files/transitions", { list: "FileStageTransitionDtoSchema" }],
  [officeSetupApi.platform.fileWorkflow, "setStageRequiredFields", ["T", "O", "S", body], "PUT /platform/tenants/T/offices/O/modules/ops_files/stages/S/required-fields", { list: "FileStageRequiredFieldDtoSchema" }],
  [officeSetupApi.platform.expenseCategories, "list", ["T", "O"], "GET /platform/tenants/T/offices/O/expense-categories", { one: "ExpenseCategoryListDtoSchema" }],
  [officeSetupApi.platform.expenseCategories, "create", ["T", "O", body], "POST /platform/tenants/T/offices/O/expense-categories", { one: "ExpenseCategoryDtoSchema" }],
  [officeSetupApi.platform.expenseCategories, "update", ["T", "O", "C", body], "PATCH /platform/tenants/T/offices/O/expense-categories/C", { one: "ExpenseCategoryDtoSchema" }],
  [officeSetupApi.platform.expenseCategories, "archive", ["T", "O", "C"], "POST /platform/tenants/T/offices/O/expense-categories/C/archive", { one: "ExpenseCategoryDtoSchema" }],
  [officeSetupApi.platform.paymentMethods, "listPaymentMethods", ["T", "O"], "GET /platform/tenants/T/offices/O/finances/payment-methods", { one: "PaymentMethodListDtoSchema" }],
  [officeSetupApi.platform.paymentMethods, "createPaymentMethod", ["T", "O", body], "POST /platform/tenants/T/offices/O/finances/payment-methods", { one: "PaymentMethodDtoSchema" }],
  [officeSetupApi.platform.paymentMethods, "renamePaymentMethod", ["T", "O", "M", body], "PATCH /platform/tenants/T/offices/O/finances/payment-methods/M", { one: "PaymentMethodDtoSchema" }],
  [officeSetupApi.platform.paymentMethods, "reorderPaymentMethods", ["T", "O", body], "POST /platform/tenants/T/offices/O/finances/payment-methods/reorder", { one: "PaymentMethodListDtoSchema" }],
  [officeSetupApi.platform.paymentMethods, "archivePaymentMethod", ["T", "O", "M"], "POST /platform/tenants/T/offices/O/finances/payment-methods/M/archive", { one: "PaymentMethodDtoSchema" }],
  [officeSetupApi.platform.roles, "list", ["T", "O"], "GET /platform/tenants/T/offices/O/roles", { list: "RoleDtoSchema" }],
  [officeSetupApi.platform.roles, "create", ["T", "O", body], "POST /platform/tenants/T/offices/O/roles", { one: "RoleDtoSchema" }],
  [officeSetupApi.platform.roles, "update", ["T", "O", "R", body], "PATCH /platform/tenants/T/offices/O/roles/R", { one: "RoleDtoSchema" }],
  [officeSetupApi.platform.roles, "delete", ["T", "O", "R"], "DELETE /platform/tenants/T/offices/O/roles/R", deleted],
  [commerceProductsApi, "listFieldDefinitions", ["T", "O"], `GET ${office}/field-definitions`, { list: "FieldDefinitionDtoSchema" }],
  [commerceProductsApi, "createFieldDefinition", ["T", "O", body], `POST ${office}/field-definitions`, { one: "FieldDefinitionDtoSchema" }],
  [commerceProductsApi, "updateFieldDefinition", ["T", "O", "F", body], `PATCH ${office}/field-definitions/F`, { one: "FieldDefinitionDtoSchema" }],
  [commerceProductsApi, "retireFieldDefinition", ["T", "O", "F"], `POST ${office}/field-definitions/F/retire`, { one: "FieldDefinitionDtoSchema" }],
  [commerceProductsApi, "listProducts", ["T", "O"], `GET ${commerce}/products`, { one: "ProductListDtoSchema" }],
  [commerceProductsApi, "getProduct", ["T", "O", "P"], `GET ${commerce}/products/P`, { one: "ProductDetailDtoSchema" }],
  [commerceProductsApi, "createProduct", ["T", "O", body], `POST ${commerce}/products`, { one: "ProductDetailDtoSchema" }],
  [commerceProductsApi, "updateProduct", ["T", "O", "P", body], `PATCH ${commerce}/products/P`, { one: "ProductDetailDtoSchema" }],
  [commerceProductsApi, "archiveProduct", ["T", "O", "P"], `POST ${commerce}/products/P/archive`, { one: "ProductDetailDtoSchema" }],
  [commerceProductsApi, "addVariant", ["T", "O", "P", body], `POST ${commerce}/products/P/variants`, { one: "ProductVariantDtoSchema" }],
  [commerceProductsApi, "updateVariant", ["T", "O", "V", body], `PATCH ${commerce}/variants/V`, { one: "ProductVariantDtoSchema" }],
  [commerceProductsApi, "archiveVariant", ["T", "O", "V"], `POST ${commerce}/variants/V/archive`, { one: "ProductVariantDtoSchema" }],
  [commerceCustomersApi, "listCustomers", ["T", "O"], `GET ${commerce}/customers`, { one: "CustomerListDtoSchema" }],
  [commerceCustomersApi, "getCustomer", ["T", "O", "C"], `GET ${commerce}/customers/C`, { one: "CustomerDetailDtoSchema" }],
  [commerceCustomersApi, "createCustomer", ["T", "O", body], `POST ${commerce}/customers`, { one: "CustomerDetailDtoSchema" }],
  [commerceCustomersApi, "updateCustomer", ["T", "O", "C", body], `PATCH ${commerce}/customers/C`, { one: "CustomerDetailDtoSchema" }],
  [commerceCustomersApi, "archiveCustomer", ["T", "O", "C"], `POST ${commerce}/customers/C/archive`, { one: "CustomerDetailDtoSchema" }],
  [commerceStockApi, "adjustStock", ["T", "O", "V", body], `POST ${commerce}/variants/V/stock/adjust`, { one: "StockMovementDtoSchema" }],
  [commerceStockApi, "receiveStock", ["T", "O", "V", body], `POST ${commerce}/variants/V/stock/receive`, { one: "StockMovementDtoSchema" }],
  [commerceStockApi, "listStockMovements", ["T", "O"], `GET ${commerce}/stock/movements`, { one: "StockMovementListDtoSchema" }],
  [commerceStockApi, "listLowStock", ["T", "O"], `GET ${commerce}/stock/low`, { one: "LowStockListDtoSchema" }],
  [commerceOrdersApi, "getOfficeSummary", ["T", "O"], `GET ${office}/summary`, { one: "OfficeSummaryDtoSchema" }],
  [commerceAnalyticsApi, "getAnalytics", ["T", "O"], `GET ${commerce}/analytics`, { one: "CommerceAnalyticsDtoSchema" }],
  [commerceOrdersApi, "listOrders", ["T", "O"], `GET ${commerce}/orders`, { one: "OrderListDtoSchema" }],
  [commerceOrdersApi, "getOrder", ["T", "O", "R"], `GET ${commerce}/orders/R`, { one: "OrderDetailDtoSchema" }],
  [commerceOrdersApi, "createOrder", ["T", "O", body, "key"], `POST ${commerce}/orders`, { one: "OrderDetailDtoSchema" }],
  [commerceOrdersApi, "updateOrderStatus", ["T", "O", "R", body], `POST ${commerce}/orders/R/status`, { one: "OrderDetailDtoSchema" }],
  [commerceOrdersApi, "cancelOrder", ["T", "O", "R", body], `POST ${commerce}/orders/R/cancel`, { one: "OrderDetailDtoSchema" }],

  [officeFinancialsApi.wallets, "list", ["T", "O"], `GET ${office}/wallets`, { one: "WalletListDtoSchema" }],
  [officeFinancialsApi.wallets, "get", ["T", "O", "W"], `GET ${office}/wallets/W`, { one: "WalletDtoSchema" }],
  [officeFinancialsApi.wallets, "create", ["T", "O", body], `POST ${office}/wallets`, { one: "WalletDtoSchema" }],
  [officeFinancialsApi.wallets, "statement", ["T", "O", "W"], `GET ${office}/wallets/W/statement`, { one: "WalletStatementDtoSchema" }],
  [officeFinancialsApi.wallets, "settle", ["T", "O", "W", body], `POST ${office}/wallets/W/settlements`, { one: "WalletTransactionDtoSchema" }],
  [officeFinancialsApi.wallets, "adjust", ["T", "O", "W", body], `POST ${office}/wallets/W/adjustments`, { one: "WalletTransactionDtoSchema" }],
  [officeFinancialsApi.requisitions, "list", ["T", "O"], `GET ${office}/requisitions`, { one: "RequisitionListDtoSchema" }],
  [officeFinancialsApi.requisitions, "create", ["T", "O", body], `POST ${office}/requisitions`, { one: "RequisitionDtoSchema" }],
  [officeFinancialsApi.requisitions, "approve", ["T", "O", "R", body], `POST ${office}/requisitions/R/approve`, { one: "RequisitionDtoSchema" }],
  [officeFinancialsApi.requisitions, "reject", ["T", "O", "R", body], `POST ${office}/requisitions/R/reject`, { one: "RequisitionDtoSchema" }],
  [officeFinancialsApi.requisitions, "disburse", ["T", "O", "R"], `POST ${office}/requisitions/R/disburse`, { one: "RequisitionDtoSchema" }],
  [officeFinancialsApi.expenseCategories, "list", ["T", "O"], `GET ${office}/expense-categories`, { one: "ExpenseCategoryListDtoSchema" }],
  [officeFinancialsApi.expenseCategories, "create", ["T", "O", body], `POST ${office}/expense-categories`, { one: "ExpenseCategoryDtoSchema" }],
  [officeFinancialsApi.expenseCategories, "update", ["T", "O", "C", body], `PATCH ${office}/expense-categories/C`, { one: "ExpenseCategoryDtoSchema" }],
  [officeFinancialsApi.expenseCategories, "archive", ["T", "O", "C"], `POST ${office}/expense-categories/C/archive`, { one: "ExpenseCategoryDtoSchema" }],
  [officeFinancialsApi.expenses, "list", ["T", "O"], `GET ${office}/expenses`, { one: "ExpenseListDtoSchema" }],
  [officeFinancialsApi.expenses, "create", ["T", "O", body], `POST ${office}/expenses`, { one: "ExpenseDtoSchema" }],
  [officeFinancialsApi.expenses, "void", ["T", "O", "E", body], `POST ${office}/expenses/E/void`, { one: "ExpenseDtoSchema" }],
  [expenseReceiptsApi, "requestUpload", ["T", "O", "E", body], `POST ${office}/expenses/E/receipts/upload-url`, { one: "ReceiptUploadDtoSchema" }],
  [expenseReceiptsApi, "confirm", ["T", "O", "E", body], `POST ${office}/expenses/E/receipts`, { one: "ReceiptDtoSchema" }],
  [expenseReceiptsApi, "list", ["T", "O", "E"], `GET ${office}/expenses/E/receipts`, { one: "ReceiptListDtoSchema" }],
  [expenseReceiptsApi, "link", ["T", "O", "E", "R"], `GET ${office}/expenses/E/receipts/R/link`, { one: "ReceiptLinkDtoSchema" }],
  [expenseReceiptsApi, "delete", ["T", "O", "E", "R"], `DELETE ${office}/expenses/E/receipts/R`, "no body"],
  [officeFinancialsApi.expenses, "totals", ["T", "O", { fileId: "F" }], `GET ${office}/expenses/totals`, { one: "ExpenseTotalsDtoSchema" }],
  [officeFinancialsApi.opsFiles, "list", ["T", "O"], `GET ${office}/files`, { one: "FileListDtoSchema" }],
  [financesApi, "getSummary", ["T", "O"], `GET ${office}/finances/summary`, { one: "FinanceSummaryDtoSchema" }],
  [financesApi, "listBalances", ["T", "O"], `GET ${office}/finances/balances`, { one: "ClientBalanceListDtoSchema" }],
  [financesApi, "getClientLedger", ["T", "O", "C"], `GET ${office}/finances/clients/C/ledger`, { one: "LedgerStatementDtoSchema" }],
  [financesApi, "listPayments", ["T", "O"], `GET ${office}/finances/payments`, { one: "PaymentListDtoSchema" }],
  [financesApi, "recordPayment", ["T", "O", "C", body], `POST ${office}/finances/clients/C/payments`, { one: "PaymentResultDtoSchema" }],
  [financesApi, "voidPayment", ["T", "O", "P", body], `POST ${office}/finances/payments/P/void`, { one: "PaymentResultDtoSchema" }],
  [financesApi, "adjustLedger", ["T", "O", "C", body], `POST ${office}/finances/clients/C/adjustments`, { one: "LedgerEntryDtoSchema" }],
  [financesApi, "listPaymentMethods", ["T", "O"], `GET ${office}/finances/payment-methods`, { one: "PaymentMethodListDtoSchema" }],
  [financesApi, "createPaymentMethod", ["T", "O", body], `POST ${office}/finances/payment-methods`, { one: "PaymentMethodDtoSchema" }],
  [financesApi, "renamePaymentMethod", ["T", "O", "M", body], `PATCH ${office}/finances/payment-methods/M`, { one: "PaymentMethodDtoSchema" }],
  [financesApi, "reorderPaymentMethods", ["T", "O", body], `POST ${office}/finances/payment-methods/reorder`, { one: "PaymentMethodListDtoSchema" }],
  [financesApi, "archivePaymentMethod", ["T", "O", "M"], `POST ${office}/finances/payment-methods/M/archive`, { one: "PaymentMethodDtoSchema" }],
  [invoicesApi, "list", ["T", "O"], `GET ${office}/invoices`, { one: "InvoiceListDtoSchema" }],
  [invoicesApi, "create", ["T", "O", body], `POST ${office}/invoices`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "get", ["T", "O", "I"], `GET ${office}/invoices/I`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "update", ["T", "O", "I", body], `PUT ${office}/invoices/I`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "preview", ["T", "O", "I", body], `POST ${office}/invoices/I/preview`, { one: "InvoicePreviewDtoSchema" }],
  [invoicesApi, "getTemplateUpgrade", ["T", "O", "I"], `GET ${office}/invoices/I/template-upgrade`, { one: "InvoiceTemplateUpgradeDtoSchema" }],
  [invoicesApi, "applyTemplateUpgrade", ["T", "O", "I", body], `POST ${office}/invoices/I/template-upgrade`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "issue", ["T", "O", "I", body], `POST ${office}/invoices/I/issue`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "void", ["T", "O", "I", body], `POST ${office}/invoices/I/void`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "previewRevision", ["T", "O", "I", body], `POST ${office}/invoices/I/revisions/preview`, { one: "InvoiceRevisionPreviewDtoSchema" }],
  [invoicesApi, "createRevision", ["T", "O", "I", body], `POST ${office}/invoices/I/revisions`, { one: "InvoiceDtoSchema" }],
  [invoicesApi, "listRevisions", ["T", "O", "I"], `GET ${office}/invoices/I/revisions`, { one: "InvoiceRevisionListDtoSchema" }],
  [invoicesApi, "getRevision", ["T", "O", "I", 0], `GET ${office}/invoices/I/revisions/0`, { one: "InvoiceRevisionDtoSchema" }],
  [opsFilesApi, "listFiles", ["T", "O"], `GET ${office}/files`, { one: "FileListDtoSchema" }],
  [opsFilesApi, "createFile", ["T", "O", body], `POST ${office}/files`, { one: "FileDtoSchema" }],
  [opsFilesApi, "getFile", ["T", "O", "F"], `GET ${office}/files/F`, { one: "FileDtoSchema" }],
  [opsFilesApi, "updateFile", ["T", "O", "F", body], `PATCH ${office}/files/F`, { one: "FileDtoSchema" }],
  [opsFilesApi, "moveFileStage", ["T", "O", "F", body], `POST ${office}/files/F/move-stage`, { one: "FileDtoSchema" }],
  [opsFilesApi, "completeFile", ["T", "O", "F"], `POST ${office}/files/F/complete`, { one: "FileDtoSchema" }],
  [opsFilesApi, "cancelFile", ["T", "O", "F"], `POST ${office}/files/F/cancel`, { one: "FileDtoSchema" }],
  [opsFilesApi, "archiveFile", ["T", "O", "F"], `POST ${office}/files/F/archive`, { one: "FileDtoSchema" }],
  [opsFilesApi, "listFileHistory", ["T", "O", "F"], `GET ${office}/files/F/history`, { one: "FileStageHistoryListDtoSchema" }],
  [opsFilesApi, "getWorkflow", ["T", "O"], `GET ${office}/modules/ops_files/workflow`, { one: "FileWorkflowDtoSchema" }],
  [opsFilesApi, "createStage", ["T", "O", body], `POST ${office}/modules/ops_files/stages`, { one: "FileStageDtoSchema" }],
  [opsFilesApi, "updateStage", ["T", "O", "S", body], `PATCH ${office}/modules/ops_files/stages/S`, { one: "FileStageDtoSchema" }],
  [opsFilesApi, "reorderStages", ["T", "O", body], `PUT ${office}/modules/ops_files/stages/reorder`, { list: "FileStageDtoSchema" }],
  [opsFilesApi, "retireStage", ["T", "O", "S"], `DELETE ${office}/modules/ops_files/stages/S`, { one: "FileStageDtoSchema" }],
  [opsFilesApi, "replaceTransitions", ["T", "O", body], `PUT ${office}/modules/ops_files/transitions`, { list: "FileStageTransitionDtoSchema" }],
  [opsFilesApi, "setStageRequiredFields", ["T", "O", "S", body], `PUT ${office}/modules/ops_files/stages/S/required-fields`, { list: "FileStageRequiredFieldDtoSchema" }],
];

/** Never called on `/api/v1` in `http` mode: mock-only, or Better Auth's `/api/auth/*`. */
const NOT_IN_HTTP = new Map<object, string[]>([
  [authApi, ["getDemoPresets", "signInEmail", "signOut", "resendVerificationEmail", "requestPasswordReset", "resetPassword", "updateUser", "changePassword", "enableTwoFactor", "verifyTwoFactorTotp", "verifyTwoFactorBackupCode", "disableTwoFactor"]],
  [platformTenantsApi, ["create", "update", "archive", "delete", "createOffice"]],
  [officeSettingsApi, ["get", "update"]],
  // The cross-origin PUT to the presigned storage URL, not an API call.
  [expenseReceiptsApi, ["putFile"]],
  // Binary PDF download uses `apiFetchBinary` instead of `apiFetch`.
  [invoicesApi, ["exportPdf"]],
]);

function assertSchema(actual: z.ZodType | null, expected: Expected): void {
  if (expected === "no body") {
    expect(actual).toBeNull();
    return;
  }
  const named = contracts as unknown as Record<string, z.ZodType>;
  if ("keys" in expected) {
    const { shape } = actual as z.ZodObject;
    expect(Object.keys(shape).sort()).toEqual([...expected.keys].sort());
  } else if ("list" in expected) {
    expect(named[expected.list]).toBeDefined();
    expect((actual as z.ZodArray).element).toBe(named[expected.list]);
  } else {
    expect(named[expected.one]).toBeDefined();
    expect(actual).toBe(named[expected.one]);
  }
}

async function request(api: object, fn: string, args: unknown[]) {
  const call = (api as Record<string, (...a: unknown[]) => unknown>)[fn];
  await call(...args);
  const [path, options] = vi.mocked(apiFetch).mock.calls[0] as unknown as [
    string,
    { method?: string; schema: z.ZodType | null },
  ];
  return { route: `${options.method ?? "GET"} ${path}`, schema: options.schema };
}

describe("allowed-view endpoints use Qrew's schema for their route", () => {
  beforeEach(() => vi.mocked(apiFetch).mockClear());

  describe("happy paths", () => {
    it.each(ROUTES.map((row) => [row[3], row] as const))("%s", async (_route, row) => {
      const [api, fn, args, route, expected] = row;
      const sent = await request(api, fn, args);
      expect(sent.route).toBe(route);
      assertSchema(sent.schema, expected);
    });
  });

  describe("edge cases", () => {
    it("covers every endpoint of the listed modules, or says why not", () => {
      const missing: string[] = [];
      for (const api of new Set(ROUTES.map((row) => row[0]))) {
        for (const fn of Object.keys(api)) {
          const listed = ROUTES.some((row) => row[0] === api && row[1] === fn);
          if (!listed && !NOT_IN_HTTP.get(api)?.includes(fn)) missing.push(fn);
        }
      }
      expect(missing).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("rejects a qrew1 schema that belongs to another route", async () => {
      const sent = await request(tenantWorkspaceApi, "listMyOffices", ["T"]);
      expect(() => assertSchema(sent.schema, { list: "OfficeAssignmentDtoSchema" })).toThrow();
    });
  });
});
