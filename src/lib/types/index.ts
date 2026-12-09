import type { AuditLogEntry, RolesByLevel, TenantStudioRole } from "./access";
import type { SubscriptionPlan } from "./billing";
import type {
  InvoiceTemplate,
  OfficeConfig,
  OperationalFile,
  PremadeDeliverable,
} from "./office-config";
import type {
  Department,
  DepartmentMember,
  MemberActivity,
  MemberTask,
} from "./organisation";
import type {
  CurrentUser,
  Office,
  OfficeStaff,
  Tenant,
  TenantMember,
  User,
} from "./tenancy";
import type { WorkflowWorkspaceBucket } from "./workflows";

export * from "./shared";
export * from "./tenancy";
export * from "./access";
export * from "./organisation";
export * from "./office-config";
export * from "./billing";
export * from "./workflows";

export interface PlatformStateData {
  currentUser: CurrentUser;
  users: User[];
  tenants: Tenant[];
  offices: Office[];
  tenantMembers: TenantMember[];
  officeStaff: OfficeStaff[];
  departments: Department[];
  departmentMembers: DepartmentMember[];
  officeConfigs: Record<string, OfficeConfig>;
  memberTasks: MemberTask[];
  memberActivity: MemberActivity[];
  roles: RolesByLevel;
  tenantStudioRoles?: TenantStudioRole[];
  auditLogs: AuditLogEntry[];
  operationalFiles: OperationalFile[];
  premadeDeliverables: PremadeDeliverable[];
  invoiceTemplates: InvoiceTemplate[];
  subscriptionPlans?: SubscriptionPlan[];
  workflowWorkspaces?: Record<string, WorkflowWorkspaceBucket>;
}
