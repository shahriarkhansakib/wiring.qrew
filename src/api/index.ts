// Screens import from here: hooks, ApiError and query keys. Endpoint functions are exported
// for non-React callers and tests; screens should prefer the hooks.
export { API_MODE, type ApiMode } from "./config";
export { api } from "./endpoints";
export { ApiError, isApiError, CLIENT_ERROR_CODES, type ApiErrorDetail } from "./errors";
export { queryKeys } from "./query-keys";
export {
  useTenantOffices,
  useTenants,
  type TenantOfficesResult,
  type TenantOfficesState,
} from "./hooks/platform-tenants";
export {
  useCreatePlan,
  useDeletePlan,
  usePlanTenants,
  useResetPlans,
  useSubscriptionPlans,
  useUpdatePlan,
  type PlanTenantsResult,
  type PlanTenantsState,
} from "./hooks/subscription-plans";
export {
  useCreateWorkflow,
  useCreateWorkflowFolder,
  useDeleteWorkflow,
  useDeleteWorkflowFolder,
  useOfficeWorkflows,
  usePublishWorkflow,
  useRenameWorkflowFolder,
  useSaveWorkflowGraph,
  useUpdateWorkflow,
} from "./hooks/workflows";
export { createQueryClient } from "./query-client";
