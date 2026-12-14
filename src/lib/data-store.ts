import type { OfficePageConfig, OfficePageId, OfficeWorkspaceConfig } from "./office-sections-config";
import { LocalStorageQrewRepository, type QrewRepository } from "./repository";
import { getDefaultStoreData } from "./store-defaults";
import type { OfficeSlug, TenantSlug } from "./slugs";
import * as account from "./store/account";
import * as audit from "./store/access/audit";
import * as roles from "./store/access/roles";
import * as studioRoles from "./store/access/studio-roles";
import * as billing from "./store/billing";
import { cloneValue, type StoreContext } from "./store/context";
import * as officeConfig from "./store/office-config";
import * as organisation from "./store/organisation";
import * as memberships from "./store/tenancy/memberships";
import * as offices from "./store/tenancy/offices";
import * as tenants from "./store/tenancy/tenants";
import * as users from "./store/tenancy/users";
import type {
  AuditLogEntry,
  CreateOfficeRoleInput,
  CreateSubscriptionPlanInput,
  CurrentUser,
  DeleteSubscriptionPlanResult,
  Department,
  DepartmentMember,
  DepartmentMemberWithUser,
  InvoiceTemplate,
  MemberActivity,
  MemberTask,
  Office,
  OfficeConfig,
  OfficeStaff,
  OfficeStaffWithUser,
  OfficeWithCounts,
  OfficeWithDetails,
  OperationalFile,
  PlatformStateData,
  PremadeDeliverable,
  RoleDefinition,
  RolesByLevel,
  SubscriptionPlan,
  Tenant,
  TenantMember,
  TenantMemberWithUser,
  TenantStudioRole,
  TenantWithCounts,
  TenantWithDetails,
  UpdateOfficeRoleInput,
  UpdateSubscriptionPlanInput,
  User,
  UserDetails,
  UserWithCounts,
} from "./types";

export { LocalStorageQrewRepository, OBSOLETE_STORAGE_KEYS, type QrewRepository } from "./repository";
export { slugifyTenantName } from "./store/account";
export { DEFAULT_PLAN_CURRENCY, normalizePlanCurrency } from "./store/billing";

export class DataStore {
  public data: PlatformStateData;
  private readonly repo: QrewRepository;
  private readonly ctx: StoreContext;

  constructor(repo: QrewRepository = new LocalStorageQrewRepository(), initialData?: PlatformStateData) {
    this.repo = repo;
    this.data = initialData ? cloneValue(initialData) : cloneValue(getDefaultStoreData());
    const getData = () => this.data;
    this.ctx = {
      get data() {
        return getData();
      },
      save: () => this.save(),
      addAuditLog: (actor, action, resourceType, resourceId, description) =>
        this.addAuditLog(actor, action, resourceType, resourceId, description),
      clone: cloneValue,
      getTenants: () => this.getTenants(),
      getTenantById: (id) => this.getTenantById(id),
      getOfficeById: (id) => this.getOfficeById(id),
      getUserById: (id) => this.getUserById(id),
      createTenant: (input) => this.createTenant(input),
    };
  }

  hydrateFromStorage(): PlatformStateData {
    this.data = this.repo.loadSync();
    return this.data;
  }
  save(): void { this.repo.saveSync(this.data); }
  reset(): PlatformStateData {
    this.data = this.repo.resetSync();
    return this.data;
  }

  // --- Current User & Platform Users (tenancy) ---
  getCurrentUser(): CurrentUser { return users.getCurrentUser(this.ctx); }
  setCurrentUser(userId: string): CurrentUser | null { return users.setCurrentUser(this.ctx, userId); }
  updateCurrentUser(input: { name: string; email: string }): CurrentUser { return users.updateCurrentUser(this.ctx, input); }
  getPlatformUsers(): UserWithCounts[] { return users.getPlatformUsers(this.ctx); }
  getUsers(): UserWithCounts[] { return users.getPlatformUsers(this.ctx); }
  getUserById(userId?: string | null): UserDetails | null { return users.getUserById(this.ctx, userId); }
  getUserDetails(userId: string): UserDetails | null { return users.getUserDetails(this.ctx, userId); }
  createPlatformUser(input: { name: string; email: string; platformRole?: string }): User {
    return users.createPlatformUser(this.ctx, input);
  }
  updatePlatformUser(userId: string, updates: Partial<User>): User | null {
    return users.updatePlatformUser(this.ctx, userId, updates);
  }

  // --- Statistics & Tenants (tenancy) ---
  getStats() { return tenants.getStats(this.ctx); }
  getTenants(): TenantWithCounts[] { return tenants.getTenants(this.ctx); }
  getTenantById(id?: string | null): TenantWithDetails | null { return tenants.getTenantById(this.ctx, id); }
  createTenant(input: { name: string; ownerName: string; ownerEmail: string; plan?: string; status?: string }): Tenant {
    return tenants.createTenant(this.ctx, input);
  }
  updateTenant(id: string, updates: Partial<Tenant>): Tenant | null { return tenants.updateTenant(this.ctx, id, updates); }
  deleteTenant(id: string): boolean { return tenants.deleteTenant(this.ctx, id); }

  // --- Offices (tenancy) ---
  getOfficesByTenant(tenantId?: string | null): OfficeWithCounts[] { return offices.getOfficesByTenant(this.ctx, tenantId); }
  getOfficeById(officeId?: string | null): OfficeWithDetails | null { return offices.getOfficeById(this.ctx, officeId); }
  getOfficeRouteSlugs(officeId: string): { tenantSlug: TenantSlug; officeSlug: OfficeSlug } {
    return offices.getOfficeRouteSlugs(this.ctx, officeId);
  }
  createOffice(tenantId: string, input: { name: string; location?: string; slug?: string }): Office {
    return offices.createOffice(this.ctx, tenantId, input);
  }
  updateOffice(officeId: string, updates: Partial<Office>, tenantId?: string): Office {
    return offices.updateOffice(this.ctx, officeId, updates, tenantId);
  }
  deleteOffice(officeId: string, tenantId?: string): boolean { return offices.deleteOffice(this.ctx, officeId, tenantId); }

  // --- Tenant Members & Office Staff (tenancy) ---
  getTenantMembers(tenantId?: string | null): TenantMemberWithUser[] { return memberships.getTenantMembers(this.ctx, tenantId); }
  addTenantMember(tenantId: string, input: { userId?: string; name?: string; email?: string; tenantRole?: string }): TenantMemberWithUser {
    return memberships.addTenantMember(this.ctx, tenantId, input);
  }
  updateTenantMemberRole(tenantId: string, userId: string, newRole: string): TenantMember {
    return memberships.updateTenantMemberRole(this.ctx, tenantId, userId, newRole);
  }
  removeTenantMember(tenantId: string, userId: string): boolean { return memberships.removeTenantMember(this.ctx, tenantId, userId); }
  getOfficeStaff(officeId: string): OfficeStaffWithUser[] { return memberships.getOfficeStaff(this.ctx, officeId); }
  getEligibleUsersForOffice(officeId: string) { return memberships.getEligibleUsersForOffice(this.ctx, officeId); }
  addOfficeStaff(officeId: string, input: { userId?: string; name?: string; email?: string; officeRole?: string }): OfficeStaffWithUser {
    return memberships.addOfficeStaff(this.ctx, officeId, input);
  }
  updateOfficeStaffRole(officeId: string, userId: string, newRole: string): OfficeStaff {
    return memberships.updateOfficeStaffRole(this.ctx, officeId, userId, newRole);
  }
  removeOfficeStaff(officeId: string, userId: string): boolean { return memberships.removeOfficeStaff(this.ctx, officeId, userId); }

  // --- Roles, Studio Roles & Audit Logs (access) ---
  getRoles(level: "platform" | "tenant" | "office"): RoleDefinition[];
  getRoles(): RolesByLevel;
  getRoles(level?: string): RoleDefinition[] | RolesByLevel { return roles.getRoles(this.ctx, level); }
  getOfficeRoles(officeId?: string | null, tenantId?: string | null): RoleDefinition[] {
    return roles.getOfficeRoles(this.ctx, officeId, tenantId);
  }
  getOfficeRoleById(roleId: string): RoleDefinition | null { return roles.getOfficeRoleById(this.ctx, roleId); }
  createOfficeRole(input: CreateOfficeRoleInput): RoleDefinition { return roles.createOfficeRole(this.ctx, input); }
  updateOfficeRole(roleId: string, updates: UpdateOfficeRoleInput): RoleDefinition {
    return roles.updateOfficeRole(this.ctx, roleId, updates);
  }
  duplicateOfficeRole(roleId: string, tenantId?: string, officeId?: string): RoleDefinition {
    return roles.duplicateOfficeRole(this.ctx, roleId, tenantId, officeId);
  }
  deleteOfficeRole(roleId: string, fallbackRoleName = "Office Staff") {
    return roles.deleteOfficeRole(this.ctx, roleId, fallbackRoleName);
  }
  resetOfficeRoleToDefault(roleId: string): RoleDefinition { return roles.resetOfficeRoleToDefault(this.ctx, roleId); }
  getAssignedCountForRole(roleName: string, level: string, officeId?: string): number {
    return roles.getAssignedCountForRole(this.ctx, roleName, level, officeId);
  }
  getTenantStudioRoles(tenantId: string): TenantStudioRole[] { return studioRoles.getTenantStudioRoles(this.ctx, tenantId); }
  createTenantStudioRole(
    tenantId: string,
    input: { name: string; key: string; color: string; scopeType: "tenant" | "office"; officeId?: string | null; permissions: readonly string[] },
  ): TenantStudioRole {
    return studioRoles.createTenantStudioRole(this.ctx, tenantId, input);
  }
  updateTenantStudioRole(
    tenantId: string,
    roleId: string,
    patch: { name?: string; color?: string; permissions?: readonly string[] },
  ): TenantStudioRole | null {
    return studioRoles.updateTenantStudioRole(this.ctx, tenantId, roleId, patch);
  }
  deleteTenantStudioRole(tenantId: string, roleId: string): boolean {
    return studioRoles.deleteTenantStudioRole(this.ctx, tenantId, roleId);
  }
  getAssignableTenantRoles(tenantId: string) { return studioRoles.getAssignableTenantRoles(this.ctx, tenantId); }
  getAuditLogs(): AuditLogEntry[] { return audit.getAuditLogs(this.ctx); }
  getAuditLogsByTenant(tenantId?: string | null): AuditLogEntry[] { return audit.getAuditLogsByTenant(this.ctx, tenantId); }
  getAuditLogsByOffice(officeId: string): AuditLogEntry[] { return audit.getAuditLogsByOffice(this.ctx, officeId); }
  addAuditLog(actor: string | undefined, action: string, resourceType: string, resourceId: string, description: string): AuditLogEntry {
    return audit.addAuditLog(this.ctx, actor, action, resourceType, resourceId, description);
  }

  // --- Office Configuration, Files & Invoice Templates (office-config) ---
  getOfficeConfig(officeId: string, _version?: number): OfficeConfig { return officeConfig.getOfficeConfig(this.ctx, officeId, _version); }
  saveOfficeConfig(officeId: string, specs: Partial<OfficeConfig>): OfficeConfig {
    return officeConfig.saveOfficeConfig(this.ctx, officeId, specs);
  }
  getOfficeWorkspaceConfig(officeId: string, _version?: number): OfficeWorkspaceConfig {
    return officeConfig.getOfficeWorkspaceConfig(this.ctx, officeId, _version);
  }
  saveOfficeWorkspaceConfig(
    officeId: string,
    patch: Partial<OfficeWorkspaceConfig> | ((current: OfficeWorkspaceConfig) => OfficeWorkspaceConfig),
  ): OfficeWorkspaceConfig {
    return officeConfig.saveOfficeWorkspaceConfig(this.ctx, officeId, patch);
  }
  saveOfficePageConfig(
    officeId: string,
    pageId: OfficePageId,
    patch: Partial<OfficePageConfig> | ((current: OfficePageConfig) => OfficePageConfig),
  ): OfficeWorkspaceConfig {
    return officeConfig.saveOfficePageConfig(this.ctx, officeId, pageId, patch);
  }
  resetOfficeWorkspaceConfig(officeId: string, pageId?: OfficePageId): OfficeWorkspaceConfig {
    return officeConfig.resetOfficeWorkspaceConfig(this.ctx, officeId, pageId);
  }
  getOperationalFiles(officeId: string | null = null, type: string | null = null): OperationalFile[] {
    return officeConfig.getOperationalFiles(this.ctx, officeId, type);
  }
  getOperationalFileById(fileId: string): OperationalFile | null { return officeConfig.getOperationalFileById(this.ctx, fileId); }
  getPremadeDeliverables(): PremadeDeliverable[] { return officeConfig.getPremadeDeliverables(this.ctx); }
  getInvoiceTemplates(officeId: string | null = null): InvoiceTemplate[] {
    return officeConfig.getInvoiceTemplates(this.ctx, officeId);
  }
  getInvoiceTemplateById(templateId: string): InvoiceTemplate | null {
    return officeConfig.getInvoiceTemplateById(this.ctx, templateId);
  }
  createInvoiceTemplate(officeId: string, templateData: Partial<InvoiceTemplate>): InvoiceTemplate {
    return officeConfig.createInvoiceTemplate(this.ctx, officeId, templateData);
  }
  updateInvoiceTemplate(id: string, templateData: Partial<InvoiceTemplate>): InvoiceTemplate {
    return officeConfig.updateInvoiceTemplate(this.ctx, id, templateData);
  }
  duplicateInvoiceTemplate(id: string): InvoiceTemplate { return officeConfig.duplicateInvoiceTemplate(this.ctx, id); }
  deleteInvoiceTemplate(id: string): boolean { return officeConfig.deleteInvoiceTemplate(this.ctx, id); }
  archiveInvoiceTemplate(id: string): InvoiceTemplate { return officeConfig.archiveInvoiceTemplate(this.ctx, id); }
  unarchiveInvoiceTemplate(id: string): InvoiceTemplate { return officeConfig.unarchiveInvoiceTemplate(this.ctx, id); }
  setDefaultInvoiceTemplate(officeId: string, id: string): void {
    officeConfig.setDefaultInvoiceTemplate(this.ctx, officeId, id);
  }

  // --- Departments, Department Members & Tasks (organisation) ---
  getDepartments(officeId: string | null = null): Department[] { return organisation.getDepartments(this.ctx, officeId); }
  getDepartmentById(deptId?: string | null): Department | null { return organisation.getDepartmentById(this.ctx, deptId); }
  createDepartment(deptData: {
    officeId: string; name: string; code?: string; leadName?: string; capacity?: number | string; status?: string; description?: string;
  }): Department {
    return organisation.createDepartment(this.ctx, deptData);
  }
  updateDepartment(deptId: string, updates: Partial<Department>): Department {
    return organisation.updateDepartment(this.ctx, deptId, updates);
  }
  deleteDepartment(deptId: string): boolean { return organisation.deleteDepartment(this.ctx, deptId); }
  getDepartmentMembers(deptId: string | null = null): DepartmentMemberWithUser[] {
    return organisation.getDepartmentMembers(this.ctx, deptId);
  }
  addDepartmentMember(deptId: string, userId: string, deptRole = "Staff Specialist", shift = "Standard Day (09:00 - 18:00)"): DepartmentMember {
    return organisation.addDepartmentMember(this.ctx, deptId, userId, deptRole, shift);
  }
  removeDepartmentMember(memberId: string): boolean { return organisation.removeDepartmentMember(this.ctx, memberId); }
  getMemberTasks(userId: string | null = null): MemberTask[] { return organisation.getMemberTasks(this.ctx, userId); }
  getTasksByDepartment(deptId: string): MemberTask[] { return organisation.getTasksByDepartment(this.ctx, deptId); }
  toggleTaskStatus(taskId: string): MemberTask | null { return organisation.toggleTaskStatus(this.ctx, taskId); }
  createMemberTask(userId: string, deptId: string, title: string, priority = "Normal", dueTime = "Today", category = "Operations"): MemberTask {
    return organisation.createMemberTask(this.ctx, userId, deptId, title, priority, dueTime, category);
  }
  getMemberActivities(userId: string): MemberActivity[] { return organisation.getMemberActivities(this.ctx, userId); }
  addMemberActivity(userId: string, title: string, description: string, type = "general"): MemberActivity {
    return organisation.addMemberActivity(this.ctx, userId, title, description, type);
  }

  // --- Subscription Plans & Entitlements (billing) ---
  getSubscriptionPlans(): SubscriptionPlan[] { return billing.getSubscriptionPlans(this.ctx); }
  getSubscriptionPlan(planIdOrKey: string): SubscriptionPlan | null { return billing.getSubscriptionPlan(this.ctx, planIdOrKey); }
  createSubscriptionPlan(planData: CreateSubscriptionPlanInput): SubscriptionPlan {
    return billing.createSubscriptionPlan(this.ctx, planData);
  }
  updateSubscriptionPlan(planId: string, updates: UpdateSubscriptionPlanInput): SubscriptionPlan | null {
    return billing.updateSubscriptionPlan(this.ctx, planId, updates);
  }
  deleteSubscriptionPlan(planIdOrKey: string, fallbackPlanKey: string | null = null): DeleteSubscriptionPlanResult | null {
    return billing.deleteSubscriptionPlan(this.ctx, planIdOrKey, fallbackPlanKey);
  }
  resetSubscriptionPlans(): SubscriptionPlan[] { return billing.resetSubscriptionPlans(this.ctx); }

  // --- Account Hub, Slugs & Demo Auth (account) ---
  getTenantBySlug(slug: string): TenantWithDetails | null { return account.getTenantBySlug(this.ctx, slug); }
  getAccountHolderUser(): User { return account.getAccountHolderUser(this.ctx); }
  getTenantsForAccount(userId?: string | null, email?: string | null): TenantWithCounts[] {
    return account.getTenantsForAccount(this.ctx, userId, email);
  }
  createTenantFromAccountHub(input: { name: string; slug?: string; ownerName?: string; ownerEmail?: string; userId?: string }): Tenant {
    return account.createTenantFromAccountHub(this.ctx, input);
  }
  registerDemoUser(input: { name: string; email: string }): User { return account.registerDemoUser(this.ctx, input); }
  signInDemoUser(input: { email: string; fallbackName?: string; fallbackRole?: string }): User {
    return account.signInDemoUser(this.ctx, input);
  }
}
