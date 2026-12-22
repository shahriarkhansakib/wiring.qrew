import type { SetupScope } from "../office-path";
import { createPaymentMethodsApi } from "./finances";
import { createExpenseCategoriesApi } from "./office-financials";
import { createInvoiceTemplatesApi } from "./office-invoice-templates";
import { createRoleDefinitionsApi } from "./office-roles";
import { createFileWorkflowApi } from "./ops-files";

const create = (scope: SetupScope) => ({
  invoiceTemplates: createInvoiceTemplatesApi(scope),
  fileWorkflow: createFileWorkflowApi(scope),
  expenseCategories: createExpenseCategoriesApi(scope),
  paymentMethods: createPaymentMethodsApi(scope),
  roles: createRoleDefinitionsApi(scope),
});

/** The endpoints both an office and the platform team set an office up with. */
export const officeSetupApi: Readonly<Record<SetupScope, ReturnType<typeof create>>> = {
  office: create("office"),
  platform: create("platform"),
};
