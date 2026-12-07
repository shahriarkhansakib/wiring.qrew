import {
  createDefaultOfficeWorkspaceConfig,
  resolveOfficeWorkspaceConfig,
  type OfficePageConfig,
  type OfficePageId,
  type OfficeWorkspaceConfig,
} from "./office-sections-config";
import { isCurrencyCode } from "@/contracts/proposed/currency";
import { DEFAULT_DATA, STORAGE_KEY } from "./seed-data";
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

function normalizePlanHexColor(raw?: string | null): string {
  const s = String(raw || "").trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : "";
}

/**
 * Plan currency: a circulating ISO 4217 code (src/contracts/proposed/currency.ts). Missing
 * (plans saved before #16), unknown or withdrawn codes read as USD.
 */
export const DEFAULT_PLAN_CURRENCY = "USD";

export function normalizePlanCurrency(raw?: string | null): string {
  const s = String(raw || "").trim().toUpperCase();
  return isCurrencyCode(s) ? s : DEFAULT_PLAN_CURRENCY;
}

function upgradeLegacyOfficeRoles(officeRoles?: RoleDefinition[]): RoleDefinition[] {
  const defaults = JSON.parse(JSON.stringify(DEFAULT_DATA.roles.office || [])) as RoleDefinition[];
  if (!Array.isArray(officeRoles) || officeRoles.length === 0) {
    return defaults;
  }

  const hasCanonicalKeys = officeRoles.some(
    (role) =>
      Array.isArray(role.permissions) &&
      role.permissions.some((perm) => typeof perm === "string" && perm.includes(":"))
  );
  if (!hasCanonicalKeys) {
    return defaults;
  }

  const defaultById = new Map(defaults.map((role) => [role.id, role]));
  return officeRoles.map((role) => {
    const def = defaultById.get(role.id);
    if (!def) {
      return {
        ...role,
        scopeType: role.scopeType || "office",
        isSystem: Boolean(role.isSystem),
        color: role.color || "#5865F2",
      };
    }
    return {
      ...def,
      ...role,
      key: role.key || def.key,
      scopeType: role.scopeType || def.scopeType || "office",
      isSystem: role.isSystem !== undefined ? role.isSystem : def.isSystem,
      color: role.color || def.color,
    };
  });
}

export function slugifyTenantName(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface QrewRepository {
  loadSync(): PlatformStateData;
  saveSync(data: PlatformStateData): void;
  resetSync(): PlatformStateData;
  loadAsync(): Promise<PlatformStateData>;
  saveAsync(data: PlatformStateData): Promise<void>;
}

export class LocalStorageQrewRepository implements QrewRepository {
  loadSync(): PlatformStateData {
    if (typeof window === "undefined") {
      return clone(DEFAULT_DATA);
    }

    try {
      window.localStorage.removeItem("qrew_platform_state");
      window.localStorage.removeItem("qrew_platform_state_v2");
      window.localStorage.removeItem("qrew_platform_state_v3");

      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<PlatformStateData>;
        if (!Array.isArray(parsed.tenants) || !Array.isArray(parsed.offices) || !Array.isArray(parsed.users)) {
          return this.resetSync();
        }
        const merged: PlatformStateData = {
          ...(clone(DEFAULT_DATA) as PlatformStateData),
          ...parsed,
          departments:
            parsed.departments && parsed.departments.length > 0
              ? parsed.departments
              : clone(DEFAULT_DATA.departments),
          departmentMembers:
            parsed.departmentMembers && parsed.departmentMembers.length > 0
              ? parsed.departmentMembers
              : clone(DEFAULT_DATA.departmentMembers),
          officeConfigs:
            parsed.officeConfigs && Object.keys(parsed.officeConfigs).length > 0
              ? parsed.officeConfigs
              : clone(DEFAULT_DATA.officeConfigs),
          memberTasks:
            parsed.memberTasks && parsed.memberTasks.length > 0
              ? parsed.memberTasks
              : clone(DEFAULT_DATA.memberTasks),
          memberActivity:
            parsed.memberActivity && parsed.memberActivity.length > 0
              ? parsed.memberActivity
              : clone(DEFAULT_DATA.memberActivity),
          operationalFiles:
            parsed.operationalFiles && parsed.operationalFiles.length > 0
              ? parsed.operationalFiles
              : clone(DEFAULT_DATA.operationalFiles),
          premadeDeliverables:
            parsed.premadeDeliverables && parsed.premadeDeliverables.length > 0
              ? parsed.premadeDeliverables
              : clone(DEFAULT_DATA.premadeDeliverables),
          invoiceTemplates:
            parsed.invoiceTemplates && parsed.invoiceTemplates.length > 0
              ? parsed.invoiceTemplates
              : clone(DEFAULT_DATA.invoiceTemplates),
          subscriptionPlans:
            parsed.subscriptionPlans && parsed.subscriptionPlans.length > 0
              ? parsed.subscriptionPlans
              : clone(DEFAULT_DATA.subscriptionPlans || []),
          tenantStudioRoles:
            parsed.tenantStudioRoles && parsed.tenantStudioRoles.length > 0
              ? parsed.tenantStudioRoles
              : clone(DEFAULT_DATA.tenantStudioRoles || []),
          roles: {
            platform:
              parsed.roles?.platform && parsed.roles.platform.length > 0
                ? parsed.roles.platform
                : clone(DEFAULT_DATA.roles.platform),
            tenant:
              parsed.roles?.tenant && parsed.roles.tenant.length > 0
                ? parsed.roles.tenant
                : clone(DEFAULT_DATA.roles.tenant),
            office: upgradeLegacyOfficeRoles(parsed.roles?.office),
          },
        };

        // Backfill slugs and Meridian Group demo account on older v5 snapshots
        merged.tenants = merged.tenants.map((t) => ({
          ...t,
          slug:
            t.slug ||
            (t.id === "ten_sst"
              ? "sst"
              : t.id === "ten_apex"
                ? "apex"
                : t.id === "ten_meridian"
                  ? "meridian-group"
                  : slugifyTenantName(t.name)),
        }));
        // Normalize legacy default SST office names on existing localStorage snapshots
        merged.offices = merged.offices.map((o) => {
          if (o.id === "off_ctg_port" && o.name === "Chittagong Port Office") {
            return { ...o, name: "Chittagong Store" };
          }
          if (o.id === "off_mgl_port" && o.name === "Mongla Port Office") {
            return { ...o, name: "Mongla Office" };
          }
          return o;
        });
        if (!parsed.tenantStudioRoles) {
          const hasRafiqAccount = merged.users.some((u) => u.id === "usr_rafiq_account");
          if (!hasRafiqAccount) {
            const seedUser = DEFAULT_DATA.users.find((u) => u.id === "usr_rafiq_account");
            if (seedUser) merged.users.push(clone(seedUser));
          }
          const hasMeridian = merged.tenants.some((t) => t.id === "ten_meridian");
          if (!hasMeridian) {
            const seedMeridian = DEFAULT_DATA.tenants.find((t) => t.id === "ten_meridian");
            const seedMember = DEFAULT_DATA.tenantMembers.find((tm) => tm.id === "tm_10");
            if (seedMeridian) merged.tenants.push(clone(seedMeridian));
            if (seedMember && !merged.tenantMembers.some((tm) => tm.id === seedMember.id)) {
              merged.tenantMembers.push(clone(seedMember));
            }
          }
        }
        return merged;
      }
    } catch (e) {
      console.warn("Could not read from localStorage, using initial dataset.", e);
    }

    const fresh = clone(DEFAULT_DATA);
    this.saveSync(fresh);
    return fresh;
  }

  saveSync(data: PlatformStateData): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error("Failed to write to localStorage", e);
    }
  }

  resetSync(): PlatformStateData {
    const fresh = clone(DEFAULT_DATA);
    this.saveSync(fresh);
    return fresh;
  }

  async loadAsync(): Promise<PlatformStateData> {
    return this.loadSync();
  }

  async saveAsync(data: PlatformStateData): Promise<void> {
    this.saveSync(data);
  }
}

export class DataStore {
  public data: PlatformStateData;
  private readonly repo: QrewRepository;

  constructor(repo: QrewRepository = new LocalStorageQrewRepository(), initialData?: PlatformStateData) {
    this.repo = repo;
    this.data = initialData ? clone(initialData) : clone(DEFAULT_DATA);
  }

  hydrateFromStorage(): PlatformStateData {
    this.data = this.repo.loadSync();
    return this.data;
  }

  save(): void {
    this.repo.saveSync(this.data);
  }

  reset(): PlatformStateData {
    this.data = this.repo.resetSync();
    return this.data;
  }

  // --- Current User ---
  getCurrentUser(): CurrentUser {
    return this.data.currentUser;
  }

  setCurrentUser(userId: string): CurrentUser | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;
    this.data.currentUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      platformRole: user.platformRole,
      avatar: user.name.trim().charAt(0).toUpperCase(),
    };
    this.save();
    return this.data.currentUser;
  }

  updateCurrentUser({ name, email }: { name: string; email: string }): CurrentUser {
    if (!name || !email) throw new Error("Name and email are required.");

    this.data.currentUser.name = name.trim();
    this.data.currentUser.email = email.trim();
    this.data.currentUser.avatar = name.trim().charAt(0).toUpperCase();

    const userInList = this.data.users.find((u) => u.id === this.data.currentUser.id);
    if (userInList) {
      userInList.name = this.data.currentUser.name;
      userInList.email = this.data.currentUser.email;
    }

    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE",
      "Platform User",
      this.data.currentUser.id,
      `Updated user profile (Name: "${this.data.currentUser.name}", Email: "${this.data.currentUser.email}")`
    );

    this.save();
    return this.data.currentUser;
  }

  // --- Statistics ---
  getStats() {
    return {
      totalTenants: this.data.tenants.length,
      activeTenants: this.data.tenants.filter((t) => t.status === "Active").length,
      totalOffices: this.data.offices.length,
      totalUsers: this.data.users.length,
    };
  }

  // --- Tenants ---
  getTenants(): TenantWithCounts[] {
    return this.data.tenants.map((tenant) => ({
      ...tenant,
      officeCount: this.data.offices.filter((o) => o.tenantId === tenant.id).length,
      memberCount: this.data.tenantMembers.filter((m) => m.tenantId === tenant.id).length,
    }));
  }

  getTenantById(id?: string | null): TenantWithDetails | null {
    let tenant = this.data.tenants.find((t) => t.id === id);
    if (!tenant && (id === "ten_ctg" || !id || this.data.tenants.length === 1)) {
      tenant = this.data.tenants[0];
    }
    if (!tenant) return null;
    const offices = this.getOfficesByTenant(tenant.id);
    const members = this.getTenantMembers(tenant.id);
    return {
      ...tenant,
      offices,
      members,
      officeCount: offices.length,
      memberCount: members.length,
    };
  }

  createTenant({
    name,
    ownerName,
    ownerEmail,
    plan,
    status,
  }: {
    name: string;
    ownerName: string;
    ownerEmail: string;
    plan?: string;
    status?: string;
  }): Tenant {
    const id =
      "ten_" +
      name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_")
        .substring(0, 16) +
      "_" +
      Math.floor(Math.random() * 1000);
    const date = new Date().toISOString().split("T")[0];

    let user = this.data.users.find(
      (u) => u.email.toLowerCase() === ownerEmail.toLowerCase() || u.name.toLowerCase() === ownerName.toLowerCase()
    );

    // BUSINESS RULE: A Platform Owner cannot be assigned as a Tenant Admin or Tenant Owner
    if (user && user.platformRole === "Platform Owner") {
      throw new Error(
        `Business Rule Violation: "${user.name}" is a Platform Owner. A Platform Owner cannot be a Tenant Admin or Tenant Owner.`
      );
    }

    if (!user) {
      user = {
        id: "usr_" + Math.floor(Math.random() * 9000 + 1000),
        name: ownerName,
        email: ownerEmail,
        platformRole: "Platform User",
        status: "Active",
        createdAt: date,
      };
      this.data.users.push(user);
    }

    const newTenant: Tenant = {
      id,
      name,
      ownerName: user.name,
      ownerEmail: user.email,
      status: status || "Active",
      plan: plan || "Enterprise",
      createdAt: date,
    };

    this.data.tenants.unshift(newTenant);

    this.data.tenantMembers.push({
      id: "tm_" + Date.now() + "_" + Math.floor(Math.random() * 100),
      tenantId: id,
      userId: user.id,
      tenantRole: "Tenant Admin",
      status: "Active",
      joinedAt: date,
    });

    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE",
      "Tenant",
      id,
      `Created tenant "${name}" assigned to ${ownerName}`
    );

    this.save();
    return newTenant;
  }

  updateTenant(id: string, updates: Partial<Tenant>): Tenant | null {
    const tenant = this.data.tenants.find((t) => t.id === id);
    if (!tenant) return null;

    const oldStatus = tenant.status;
    Object.assign(tenant, updates);

    let action = "UPDATE";
    let desc = `Updated tenant "${tenant.name}" properties`;
    if (updates.status && updates.status !== oldStatus) {
      action = "STATUS_CHANGE";
      desc = `${updates.status === "Active" ? "Activated" : "Suspended"} tenant "${tenant.name}"`;
    }

    this.addAuditLog(this.data.currentUser.name, action, "Tenant", id, desc);
    this.save();
    return tenant;
  }

  deleteTenant(id: string): boolean {
    const index = this.data.tenants.findIndex((t) => t.id === id);
    if (index === -1) throw new Error("Tenant not found");

    const tenant = this.data.tenants[index];

    const tenantOfficeIds = this.data.offices.filter((o) => o.tenantId === id).map((o) => o.id);
    this.data.officeStaff = this.data.officeStaff.filter((os) => !tenantOfficeIds.includes(os.officeId));
    this.data.offices = this.data.offices.filter((o) => o.tenantId !== id);
    this.data.tenantMembers = this.data.tenantMembers.filter((tm) => tm.tenantId !== id);
    this.data.tenants.splice(index, 1);

    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE",
      "Tenant",
      id,
      `Permanently deleted tenant organization "${tenant.name}"`
    );

    this.save();
    return true;
  }

  // --- Offices ---
  getOfficesByTenant(tenantId?: string | null): OfficeWithCounts[] {
    const targetId = tenantId === "ten_ctg" || !tenantId ? "ten_sst" : tenantId;
    return this.data.offices
      .filter((o) => o.tenantId === targetId || o.tenantId === tenantId)
      .map((office) => ({
        ...office,
        staffCount: this.data.officeStaff.filter((s) => s.officeId === office.id).length,
      }));
  }

  getOfficeById(officeId?: string | null): OfficeWithDetails | null {
    if (!officeId) return null;
    let office = this.data.offices.find((o) => o.id === officeId);
    if (!office && officeId === "off_ctg_agr") {
      office = this.data.offices.find((o) => o.id === "off_mgl_port");
    }
    if (!office) return null;
    const tenant = this.data.tenants.find((t) => t.id === office.tenantId);
    const staff = this.getOfficeStaff(office.id);
    return {
      ...office,
      tenant,
      staff,
      staffCount: staff.length,
    };
  }

  createOffice(tenantId: string, { name, location }: { name: string; location?: string }): Office {
    if (!tenantId) {
      throw new Error("Scope Violation: An office can only be created under an explicit tenant organization.");
    }
    const tenant = this.data.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new Error("Parent tenant not found.");

    const id =
      "off_" +
      name
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_")
        .substring(0, 14) +
      "_" +
      Math.floor(Math.random() * 1000);
    const date = new Date().toISOString().split("T")[0];

    const newOffice: Office = {
      id,
      tenantId,
      name,
      location: location || "Headquarters",
      status: "Active",
      createdAt: date,
    };

    this.data.offices.push(newOffice);
    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE",
      "Office",
      id,
      `Created office "${name}" under tenant "${tenant.name}"`
    );

    this.save();
    return newOffice;
  }

  updateOffice(officeId: string, updates: Partial<Office>, tenantId?: string): Office {
    const office = this.data.offices.find((o) => o.id === officeId);
    if (!office) throw new Error("Office not found");

    if (tenantId && office.tenantId !== tenantId) {
      throw new Error("Scope Violation: Office does not belong to the specified tenant organization.");
    }

    const oldStatus = office.status;
    const safeUpdates: Partial<Office> = { ...updates };
    delete safeUpdates.tenantId;
    delete safeUpdates.id;

    Object.assign(office, safeUpdates);

    let action = "UPDATE";
    let desc = `Updated office "${office.name}" information`;
    if (updates.status && updates.status !== oldStatus) {
      action = "STATUS_CHANGE";
      desc = `${updates.status === "Active" ? "Activated" : "Suspended"} office "${office.name}"`;
    }

    this.addAuditLog(this.data.currentUser.name, action, "Office", officeId, desc);
    this.save();
    return office;
  }

  deleteOffice(officeId: string, tenantId?: string): boolean {
    const index = this.data.offices.findIndex((o) => o.id === officeId);
    if (index === -1) throw new Error("Office not found");

    const office = this.data.offices[index];
    if (tenantId && office.tenantId !== tenantId) {
      throw new Error("Scope Violation: Office does not belong to the specified tenant organization.");
    }

    this.data.officeStaff = this.data.officeStaff.filter((os) => os.officeId !== officeId);
    this.data.offices.splice(index, 1);

    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE",
      "Office",
      officeId,
      `Deleted office branch "${office.name}"`
    );

    this.save();
    return true;
  }

  // --- Tenant Members ---
  getTenantMembers(tenantId?: string | null): TenantMemberWithUser[] {
    const targetId = tenantId === "ten_ctg" || !tenantId ? "ten_sst" : tenantId;
    return this.data.tenantMembers
      .filter((tm) => tm.tenantId === targetId || tm.tenantId === tenantId)
      .map((tm) => {
        const user = this.data.users.find((u) => u.id === tm.userId);
        return {
          ...tm,
          user: user || { id: tm.userId, name: "Unknown User", email: "unknown@qrew.io" },
        };
      });
  }

  addTenantMember(
    tenantId: string,
    { userId, name, email, tenantRole }: { userId?: string; name?: string; email?: string; tenantRole?: string }
  ): TenantMemberWithUser {
    const tenant = this.data.tenants.find((t) => t.id === tenantId);
    if (!tenant) throw new Error("Tenant not found");

    let user: User | undefined;
    if (userId) {
      user = this.data.users.find((u) => u.id === userId);
    } else if (email) {
      user = this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
      if (!user) {
        user = {
          id: "usr_" + Math.floor(Math.random() * 9000 + 1000),
          name: name || email.split("@")[0],
          email,
          platformRole: "Platform User",
          status: "Active",
          createdAt: new Date().toISOString().split("T")[0],
        };
        this.data.users.push(user);
      }
    }

    if (!user) throw new Error("User selection or valid email is required.");

    if (user.platformRole === "Platform Owner" && (tenantRole === "Tenant Admin" || !tenantRole)) {
      throw new Error(
        `Business Rule Violation: "${user.name}" is a Platform Owner. A Platform Owner cannot be assigned as a Tenant Admin.`
      );
    }

    const existing = this.data.tenantMembers.find((m) => m.tenantId === tenantId && m.userId === user.id);
    if (existing) {
      throw new Error(`"${user.name}" is already a member of this tenant.`);
    }

    const newMember: TenantMember = {
      id: "tm_" + Date.now(),
      tenantId,
      userId: user.id,
      tenantRole: tenantRole || "Tenant Member",
      status: "Active",
      joinedAt: new Date().toISOString().split("T")[0],
    };

    this.data.tenantMembers.push(newMember);

    this.addAuditLog(
      this.data.currentUser.name,
      "ADD_MEMBER",
      "Tenant Member",
      tenantId,
      `Added "${user.name}" as ${newMember.tenantRole} to tenant "${tenant.name}"`
    );

    this.save();
    return { ...newMember, user };
  }

  updateTenantMemberRole(tenantId: string, userId: string, newRole: string): TenantMember {
    const member = this.data.tenantMembers.find((m) => m.tenantId === tenantId && m.userId === userId);
    if (!member) throw new Error("Tenant membership not found.");

    const user = this.data.users.find((u) => u.id === userId);
    if (user && user.platformRole === "Platform Owner" && newRole === "Tenant Admin") {
      throw new Error(
        `Business Rule Violation: "${user.name}" is a Platform Owner and cannot hold the Tenant Admin role.`
      );
    }

    const tenant = this.data.tenants.find((t) => t.id === tenantId);
    const oldRole = member.tenantRole;
    member.tenantRole = newRole;

    this.addAuditLog(
      this.data.currentUser.name,
      "ASSIGN_ROLE",
      "Tenant Member",
      tenantId,
      `Changed role of "${user ? user.name : userId}" from "${oldRole}" to "${newRole}" in tenant "${tenant ? tenant.name : tenantId}"`
    );

    this.save();
    return member;
  }

  removeTenantMember(tenantId: string, userId: string): boolean {
    const memberIndex = this.data.tenantMembers.findIndex((m) => m.tenantId === tenantId && m.userId === userId);
    if (memberIndex === -1) throw new Error("Tenant member not found.");

    const user = this.data.users.find((u) => u.id === userId);
    const tenant = this.data.tenants.find((t) => t.id === tenantId);

    const tenantOffices = this.data.offices.filter((o) => o.tenantId === tenantId).map((o) => o.id);
    this.data.officeStaff = this.data.officeStaff.filter(
      (os) => !(tenantOffices.includes(os.officeId) && os.userId === userId)
    );

    this.data.tenantMembers.splice(memberIndex, 1);

    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE",
      "Tenant Member",
      tenantId,
      `Removed "${user ? user.name : userId}" from tenant "${tenant ? tenant.name : tenantId}" and associated offices`
    );

    this.save();
    return true;
  }

  // --- Office Staff ---
  getOfficeStaff(officeId: string): OfficeStaffWithUser[] {
    return this.data.officeStaff
      .filter((os) => os.officeId === officeId)
      .map((os) => {
        const user = this.data.users.find((u) => u.id === os.userId);
        return {
          ...os,
          user: user || { id: os.userId, name: "Unknown User", email: "unknown@qrew.io" },
        };
      });
  }

  getEligibleUsersForOffice(officeId: string) {
    const office = this.data.offices.find((o) => o.id === officeId);
    if (!office) return [];

    const tenantMembers = this.getTenantMembers(office.tenantId);
    const existingStaffUserIds = this.data.officeStaff
      .filter((os) => os.officeId === officeId)
      .map((os) => os.userId);

    return tenantMembers
      .filter((tm) => !existingStaffUserIds.includes(tm.userId))
      .map((tm) => ({
        userId: tm.userId,
        name: tm.user.name,
        email: tm.user.email,
        tenantRole: tm.tenantRole,
      }));
  }

  addOfficeStaff(
    officeId: string,
    { userId, name, email, officeRole }: { userId?: string; name?: string; email?: string; officeRole?: string }
  ): OfficeStaffWithUser {
    const office = this.data.offices.find((o) => o.id === officeId);
    if (!office) throw new Error("Office not found");

    let user: User | undefined;
    if (userId) {
      user = this.data.users.find((u) => u.id === userId);
    } else if (name && name.trim()) {
      const cleanName = name.trim();
      user = this.data.users.find((u) => u.name.toLowerCase() === cleanName.toLowerCase());
      if (!user) {
        const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, ".");
        const tenant = this.data.tenants.find((t) => t.id === office.tenantId);
        const domain = tenant ? tenant.name.toLowerCase().replace(/[^a-z0-9]/g, "") : "qrew";
        user = {
          id: "usr_" + Math.floor(Math.random() * 9000 + 1000),
          name: cleanName,
          email: email || `${slug}@${domain}.io`,
          platformRole: "Platform User",
          status: "Active",
          createdAt: new Date().toISOString().split("T")[0],
        };
        this.data.users.push(user);
      }
    }

    if (!user) {
      throw new Error("Staff name is required.");
    }

    if (user.platformRole === "Platform Owner") {
      throw new Error(
        `Business Rule Violation: "${user.name}" holds a Platform Owner principal and cannot be assigned customer office roles (ADR-0006).`
      );
    }

    const isTenantMember = this.data.tenantMembers.some(
      (tm) => tm.tenantId === office.tenantId && tm.userId === user.id
    );

    if (!isTenantMember) {
      this.data.tenantMembers.push({
        id: "tm_" + Date.now(),
        tenantId: office.tenantId,
        userId: user.id,
        tenantRole: "Tenant Member",
        status: "Active",
        joinedAt: new Date().toISOString().split("T")[0],
      });
    }

    const existing = this.data.officeStaff.find((os) => os.officeId === officeId && os.userId === user.id);
    if (existing) {
      throw new Error(`"${user.name}" is already assigned as staff in this office.`);
    }

    const newStaff: OfficeStaff = {
      id: "os_" + Date.now(),
      officeId,
      tenantId: office.tenantId,
      userId: user.id,
      officeRole: officeRole || "Office Staff",
      status: "Active",
      assignedAt: new Date().toISOString().split("T")[0],
    };

    this.data.officeStaff.push(newStaff);

    this.addAuditLog(
      this.data.currentUser.name,
      "ASSIGN_ROLE",
      "Office Staff",
      officeId,
      `Assigned "${user.name}" as ${newStaff.officeRole} in office "${office.name}"`
    );

    this.save();
    return { ...newStaff, user };
  }

  updateOfficeStaffRole(officeId: string, userId: string, newRole: string): OfficeStaff {
    const staff = this.data.officeStaff.find((s) => s.officeId === officeId && s.userId === userId);
    if (!staff) throw new Error("Staff member not found in this office.");

    const user = this.data.users.find((u) => u.id === userId);
    const office = this.data.offices.find((o) => o.id === officeId);
    const oldRole = staff.officeRole;
    staff.officeRole = newRole;

    this.addAuditLog(
      this.data.currentUser.name,
      "ASSIGN_ROLE",
      "Office Staff",
      officeId,
      `Changed office role of "${user ? user.name : userId}" from "${oldRole}" to "${newRole}" at "${office ? office.name : officeId}"`
    );

    this.save();
    return staff;
  }

  removeOfficeStaff(officeId: string, userId: string): boolean {
    const index = this.data.officeStaff.findIndex((s) => s.officeId === officeId && s.userId === userId);
    if (index === -1) throw new Error("Staff record not found.");

    const user = this.data.users.find((u) => u.id === userId);
    const office = this.data.offices.find((o) => o.id === officeId);

    this.data.officeStaff.splice(index, 1);

    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE",
      "Office Staff",
      officeId,
      `Removed "${user ? user.name : userId}" from office "${office ? office.name : officeId}"`
    );

    this.save();
    return true;
  }

  // --- Platform Users ---
  getPlatformUsers(): UserWithCounts[] {
    return this.data.users.map((u) => ({
      ...u,
      tenantCount: this.data.tenantMembers.filter((tm) => tm.userId === u.id).length,
    }));
  }

  getUsers(): UserWithCounts[] {
    return this.getPlatformUsers();
  }

  getUserById(userId?: string | null): UserDetails | null {
    if (!userId) return null;
    return this.getUserDetails(userId);
  }

  getUserDetails(userId: string): UserDetails | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;

    const tenantMemberships = this.data.tenantMembers
      .filter((tm) => tm.userId === userId)
      .map((tm) => {
        const tenant = this.data.tenants.find((t) => t.id === tm.tenantId);
        return {
          ...tm,
          tenantName: tenant ? tenant.name : tm.tenantId,
        };
      });

    const officeAssignments = this.data.officeStaff
      .filter((os) => os.userId === userId)
      .map((os) => {
        const office = this.data.offices.find((o) => o.id === os.officeId);
        const tenant = this.data.tenants.find((t) => t.id === os.tenantId);
        return {
          ...os,
          officeName: office ? office.name : os.officeId,
          tenantName: tenant ? tenant.name : os.tenantId,
        };
      });

    return {
      ...user,
      tenantMemberships,
      officeAssignments,
    };
  }

  createPlatformUser({
    name,
    email,
    platformRole,
  }: {
    name: string;
    email: string;
    platformRole?: string;
  }): User {
    const existing = this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (existing) throw new Error("A user with this email address already exists.");

    const newUser: User = {
      id: "usr_" + Math.floor(Math.random() * 9000 + 1000),
      name,
      email,
      platformRole: platformRole || "Platform User",
      status: "Active",
      createdAt: new Date().toISOString().split("T")[0],
    };

    this.data.users.unshift(newUser);

    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE",
      "Platform User",
      newUser.id,
      `Created platform user "${name}" (${email}) with role ${newUser.platformRole}`
    );

    this.save();
    return newUser;
  }

  updatePlatformUser(userId: string, updates: Partial<User>): User | null {
    const user = this.data.users.find((u) => u.id === userId);
    if (!user) return null;

    if (updates.platformRole === "Platform Owner") {
      const isTenantAdmin = this.data.tenantMembers.some(
        (tm) => tm.userId === userId && tm.tenantRole === "Tenant Admin"
      );
      if (isTenantAdmin) {
        throw new Error(
          `Business Rule Violation: "${user.name}" is currently a Tenant Admin in an organization and cannot be assigned the Platform Owner role.`
        );
      }
    }

    const oldRole = user.platformRole;
    const oldStatus = user.status;
    Object.assign(user, updates);

    let action = "UPDATE";
    let desc = `Updated user "${user.name}" profile`;

    if (updates.platformRole && updates.platformRole !== oldRole) {
      action = "ASSIGN_ROLE";
      desc = `Changed platform role of "${user.name}" from "${oldRole}" to "${updates.platformRole}"`;
    } else if (updates.status && updates.status !== oldStatus) {
      action = "STATUS_CHANGE";
      desc = `${updates.status === "Active" ? "Activated" : "Deactivated"} platform user "${user.name}"`;
    }

    this.addAuditLog(this.data.currentUser.name, action, "Platform User", userId, desc);
    this.save();
    return user;
  }

  private ensureOfficeRolesReady(): RoleDefinition[] {
    const current = this.data.roles.office;
    const hasCanonicalKeys =
      Array.isArray(current) &&
      current.length > 0 &&
      current.some(
        (role) =>
          Array.isArray(role.permissions) &&
          role.permissions.some((perm) => typeof perm === "string" && perm.includes(":"))
      );
    const hasAllMetadata =
      hasCanonicalKeys &&
      current.every((role) => role.scopeType && role.color && role.isSystem !== undefined);

    if (!hasAllMetadata) {
      this.data.roles.office = upgradeLegacyOfficeRoles(current);
    }
    return this.data.roles.office;
  }

  // --- Roles & Permissions ---
  getRoles(level: "platform" | "tenant" | "office"): RoleDefinition[];
  getRoles(): RolesByLevel;
  getRoles(level?: string): RoleDefinition[] | RolesByLevel {
    if (level === "office") {
      this.ensureOfficeRolesReady();
    }
    if (level && this.data.roles[level]) {
      return this.data.roles[level];
    }
    return this.data.roles;
  }

  getOfficeRoles(officeId?: string | null, tenantId?: string | null): RoleDefinition[] {
    const roles = this.ensureOfficeRolesReady();
    return roles.filter((role) => {
      if (role.isSystem) return true;
      if (tenantId && role.tenantId && role.tenantId !== tenantId) return false;
      if (officeId && role.officeId && role.officeId !== officeId) return false;
      return true;
    });
  }

  getOfficeRoleById(roleId: string): RoleDefinition | null {
    const roles = this.ensureOfficeRolesReady();
    return roles.find((r) => r.id === roleId) || null;
  }

  createOfficeRole(input: CreateOfficeRoleInput): RoleDefinition {
    const cleanName = (input.name || "").trim();
    if (!cleanName) throw new Error("Role name is required.");

    this.ensureOfficeRolesReady();

    const existing = this.getOfficeRoles(input.officeId, input.tenantId).find(
      (r) => r.name.toLowerCase() === cleanName.toLowerCase()
    );
    if (existing) {
      throw new Error(`An office role named "${cleanName}" already exists in this workspace.`);
    }

    const cleanKey =
      cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "custom_role";
    const rawColor = (input.color || "").trim();
    const cleanColor = /^#[0-9a-f]{6}$/i.test(rawColor) ? rawColor.toUpperCase() : "#5865F2";
    const uniquePerms = Array.from(
      new Set((input.permissions || []).filter((p) => typeof p === "string" && p.trim()))
    );

    const newRole: RoleDefinition = {
      id: `role_off_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`,
      key: cleanKey,
      name: cleanName,
      description:
        (input.description || "").trim() ||
        `Custom office-scoped role holding ${uniquePerms.length} permissions.`,
      scopeType: "office",
      isSystem: false,
      color: cleanColor,
      ...(input.tenantId ? { tenantId: input.tenantId } : {}),
      ...(input.officeId ? { officeId: input.officeId } : {}),
      permissions: uniquePerms,
    };

    this.data.roles.office.push(newRole);
    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE_ROLE",
      "Office Role",
      input.officeId || input.tenantId || "office",
      `Created custom office role "${newRole.name}" (${newRole.key}) with ${uniquePerms.length} permissions`
    );
    this.save();
    return newRole;
  }

  updateOfficeRole(roleId: string, updates: UpdateOfficeRoleInput): RoleDefinition {
    const roles = this.ensureOfficeRolesReady();
    const role = roles.find((r) => r.id === roleId);
    if (!role) throw new Error("Office role not found.");

    const oldName = role.name;
    if (updates.name !== undefined) {
      const nextName = updates.name.trim();
      if (!nextName) throw new Error("Role name cannot be empty.");
      if (role.isSystem && nextName !== role.name) {
        throw new Error(`System role "${role.name}" cannot be renamed.`);
      }
      if (!role.isSystem && nextName.toLowerCase() !== oldName.toLowerCase()) {
        const collision = this.getOfficeRoles(role.officeId, role.tenantId).find(
          (r) => r.id !== role.id && r.name.toLowerCase() === nextName.toLowerCase()
        );
        if (collision) {
          throw new Error(`Another office role named "${nextName}" already exists.`);
        }
        role.name = nextName;
        role.key =
          nextName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "") || role.key;

        this.data.officeStaff.forEach((os) => {
          const scopeMatches =
            (!role.officeId || os.officeId === role.officeId) &&
            (!role.tenantId || os.tenantId === role.tenantId);
          if (scopeMatches && os.officeRole === oldName) {
            os.officeRole = nextName;
          }
        });
      }
    }

    if (updates.description !== undefined) {
      role.description = updates.description.trim();
    }

    if (updates.color !== undefined) {
      const rawColor = updates.color.trim();
      if (/^#[0-9a-f]{6}$/i.test(rawColor)) {
        role.color = rawColor.toUpperCase();
      }
    }

    if (updates.permissions !== undefined) {
      role.permissions = Array.from(
        new Set(updates.permissions.filter((p) => typeof p === "string" && p.trim()))
      );
    }

    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE_ROLE",
      "Office Role",
      role.officeId || role.tenantId || role.id,
      `Updated office role "${role.name}" (${role.permissions.length} granted permissions)`
    );
    this.save();
    return role;
  }

  duplicateOfficeRole(roleId: string, tenantId?: string, officeId?: string): RoleDefinition {
    const source = this.getOfficeRoleById(roleId);
    if (!source) throw new Error("Source office role not found.");

    const existingNames = new Set(
      this.getOfficeRoles(officeId || source.officeId, tenantId || source.tenantId).map((r) =>
        r.name.toLowerCase()
      )
    );
    let candidate = `${source.name} (Copy)`;
    let suffix = 2;
    while (existingNames.has(candidate.toLowerCase())) {
      candidate = `${source.name} (Copy ${suffix})`;
      suffix += 1;
    }

    return this.createOfficeRole({
      name: candidate,
      description: source.description,
      color: source.color || "#5865F2",
      tenantId: tenantId || source.tenantId,
      officeId: officeId || source.officeId,
      permissions: [...source.permissions],
    });
  }

  deleteOfficeRole(
    roleId: string,
    fallbackRoleName = "Office Staff"
  ): { deletedId: string; deletedName: string; reassignedCount: number; fallbackRoleName: string } {
    const roles = this.ensureOfficeRolesReady();
    const idx = roles.findIndex((r) => r.id === roleId);
    if (idx === -1) throw new Error("Office role not found.");

    const role = roles[idx];
    if (role.isSystem) {
      throw new Error(`System role "${role.name}" cannot be deleted.`);
    }

    const fallback =
      roles.find((r) => r.id !== roleId && r.name.toLowerCase() === fallbackRoleName.toLowerCase()) ||
      roles.find((r) => r.id !== roleId && r.isSystem);
    const resolvedFallbackName = fallback ? fallback.name : "Office Staff";

    let reassignedCount = 0;
    this.data.officeStaff.forEach((os) => {
      const scopeMatches =
        (!role.officeId || os.officeId === role.officeId) &&
        (!role.tenantId || os.tenantId === role.tenantId);
      if (scopeMatches && os.officeRole === role.name) {
        os.officeRole = resolvedFallbackName;
        reassignedCount += 1;
      }
    });

    roles.splice(idx, 1);
    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE_ROLE",
      "Office Role",
      role.officeId || role.tenantId || roleId,
      `Deleted custom office role "${role.name}"${reassignedCount > 0 ? ` and reassigned ${reassignedCount} member(s) to ${resolvedFallbackName}` : ""}`
    );
    this.save();

    return {
      deletedId: roleId,
      deletedName: role.name,
      reassignedCount,
      fallbackRoleName: resolvedFallbackName,
    };
  }

  resetOfficeRoleToDefault(roleId: string): RoleDefinition {
    const roles = this.ensureOfficeRolesReady();
    const role = roles.find((r) => r.id === roleId);
    if (!role) throw new Error("Office role not found.");

    const defaultDef = (DEFAULT_DATA.roles.office || []).find((d) => d.id === roleId);
    if (!defaultDef) {
      throw new Error(`Role "${role.name}" does not have a factory baseline.`);
    }

    role.description = defaultDef.description;
    role.color = defaultDef.color;
    role.permissions = [...defaultDef.permissions];

    this.addAuditLog(
      this.data.currentUser.name,
      "RESET_ROLE",
      "Office Role",
      roleId,
      `Reset system office role "${role.name}" to factory baseline (${role.permissions.length} permissions)`
    );
    this.save();
    return role;
  }

  getAssignedCountForRole(roleName: string, level: string, officeId?: string): number {
    if (level === "platform") {
      return this.data.users.filter((u) => u.platformRole === roleName).length;
    }
    if (level === "tenant") {
      return this.data.tenantMembers.filter((tm) => tm.tenantRole === roleName).length;
    }
    if (level === "office") {
      return this.data.officeStaff.filter(
        (os) => os.officeRole === roleName && (!officeId || os.officeId === officeId)
      ).length;
    }
    return 0;
  }

  // --- Audit Logs ---
  getAuditLogs(): AuditLogEntry[] {
    return [...this.data.auditLogs].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }

  getAuditLogsByTenant(tenantId?: string | null): AuditLogEntry[] {
    const targetId = tenantId === "ten_ctg" || !tenantId ? "ten_sst" : tenantId;
    const tenantOffices = this.data.offices.filter((o) => o.tenantId === targetId).map((o) => o.id);
    return this.getAuditLogs().filter(
      (log) => log.resourceId === targetId || tenantOffices.includes(log.resourceId)
    );
  }

  getAuditLogsByOffice(officeId: string): AuditLogEntry[] {
    return this.getAuditLogs().filter(
      (log) =>
        log.resourceId === officeId ||
        (log.description && log.description.toLowerCase().includes(officeId.toLowerCase()))
    );
  }

  addAuditLog(
    actor: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    description: string
  ): AuditLogEntry {
    const pad = (n: number) => String(n).padStart(2, "0");
    const now = new Date();
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    const newLog: AuditLogEntry = {
      id: "LOG-" + Math.floor(Math.random() * 90000 + 10000),
      actor: actor || this.data.currentUser.name,
      action,
      resourceType,
      resourceId,
      description,
      timestamp,
    };

    this.data.auditLogs.unshift(newLog);
    if (this.data.auditLogs.length > 200) {
      this.data.auditLogs.pop();
    }

    this.save();
    return newLog;
  }

  // --- Office Configuration ---
  getOfficeConfig(officeId: string, _version?: number): OfficeConfig {
    void _version;
    if (!this.data.officeConfigs) this.data.officeConfigs = {};
    if (this.data.officeConfigs[officeId]) {
      return { ...this.data.officeConfigs[officeId] };
    }
    const office = this.getOfficeById(officeId);
    const officeName = office ? office.name : "Branch";
    return {
      code: officeName.slice(0, 3).toUpperCase() + "-01",
      tier: "Standard Branch Facility",
      floorArea: "5,000 sq ft",
      maxOccupancy: 50,
      operatingHours: "09:00 - 18:00 (Standard Shift)",
      primaryContact: "+880 31 000000",
      emergencyContact: "+880 31 999999",
      shifts: ["Standard Day (09:00 - 18:00)"],
      checkInGrace: "15 mins",
      accessControlMode: "Smart Card RFID",
    };
  }

  saveOfficeConfig(officeId: string, specs: Partial<OfficeConfig>): OfficeConfig {
    if (!this.data.officeConfigs) this.data.officeConfigs = {};
    this.data.officeConfigs[officeId] = {
      ...this.getOfficeConfig(officeId),
      ...specs,
    };

    const office = this.getOfficeById(officeId);
    const officeName = office ? office.name : officeId;
    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE_CONFIG",
      "Office Facility",
      officeId,
      `Updated facility specifications and operational parameters for "${officeName}"`
    );

    this.save();
    return this.data.officeConfigs[officeId];
  }

  getOfficeWorkspaceConfig(officeId: string, _version?: number): OfficeWorkspaceConfig {
    const cfg = this.getOfficeConfig(officeId, _version);
    return resolveOfficeWorkspaceConfig(officeId, cfg.workspaceConfig);
  }

  saveOfficeWorkspaceConfig(
    officeId: string,
    patch: Partial<OfficeWorkspaceConfig> | ((current: OfficeWorkspaceConfig) => OfficeWorkspaceConfig)
  ): OfficeWorkspaceConfig {
    const current = this.getOfficeWorkspaceConfig(officeId);
    const nextRaw =
      typeof patch === "function"
        ? patch(clone(current))
        : {
            ...current,
            ...patch,
            pages: patch.pages ? { ...current.pages, ...patch.pages } : current.pages,
          };
    const next = resolveOfficeWorkspaceConfig(officeId, nextRaw);
    this.saveOfficeConfig(officeId, { workspaceConfig: next });
    return next;
  }

  saveOfficePageConfig(
    officeId: string,
    pageId: OfficePageId,
    patch: Partial<OfficePageConfig> | ((current: OfficePageConfig) => OfficePageConfig)
  ): OfficeWorkspaceConfig {
    return this.saveOfficeWorkspaceConfig(officeId, (current) => {
      const prevPage = current.pages[pageId];
      const updatedPage =
        typeof patch === "function"
          ? patch(clone(prevPage))
          : {
              ...prevPage,
              ...patch,
              id: pageId,
              actions: patch.actions ? { ...prevPage.actions, ...patch.actions } : prevPage.actions,
              lists: patch.lists ? { ...prevPage.lists, ...patch.lists } : prevPage.lists,
            };
      return {
        ...current,
        pages: {
          ...current.pages,
          [pageId]: updatedPage,
        },
      };
    });
  }

  resetOfficeWorkspaceConfig(officeId: string, pageId?: OfficePageId): OfficeWorkspaceConfig {
    const defaults = createDefaultOfficeWorkspaceConfig(officeId);
    if (!pageId) {
      return this.saveOfficeWorkspaceConfig(officeId, defaults);
    }
    return this.saveOfficeWorkspaceConfig(officeId, (current) => ({
      ...current,
      pages: {
        ...current.pages,
        [pageId]: defaults.pages[pageId],
      },
    }));
  }

  // --- Departments ---
  getDepartments(officeId: string | null = null): Department[] {
    if (!this.data.departments) this.data.departments = [];
    if (officeId) {
      return this.data.departments.filter((d) => d.officeId === officeId);
    }
    return [...this.data.departments];
  }

  getDepartmentById(deptId?: string | null): Department | null {
    if (!deptId || !this.data.departments) return null;
    return this.data.departments.find((d) => d.id === deptId) || null;
  }

  createDepartment(deptData: {
    officeId: string;
    name: string;
    code?: string;
    leadName?: string;
    capacity?: number | string;
    status?: string;
    description?: string;
  }): Department {
    if (!this.data.departments) this.data.departments = [];
    const id = "dept_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 6);
    const newDept: Department = {
      id,
      officeId: deptData.officeId,
      name: (deptData.name || "").trim(),
      code: (deptData.code || "GEN").toUpperCase().trim(),
      leadName: (deptData.leadName || "Unassigned").trim(),
      capacity: parseInt(String(deptData.capacity ?? 10), 10) || 10,
      status: deptData.status || "Active",
      description: (deptData.description || "").trim(),
      createdAt: new Date().toISOString().split("T")[0],
    };

    this.data.departments.push(newDept);
    const office = this.getOfficeById(deptData.officeId);
    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE_DEPT",
      "Department",
      id,
      `Provisioned department "${newDept.name}" [${newDept.code}] at ${office ? office.name : deptData.officeId}`
    );

    this.save();
    return newDept;
  }

  updateDepartment(deptId: string, updates: Partial<Department>): Department {
    const dept = this.getDepartmentById(deptId);
    if (!dept) throw new Error("Department not found");

    if (updates.name) dept.name = updates.name.trim();
    if (updates.code) dept.code = updates.code.toUpperCase().trim();
    if (updates.leadName) dept.leadName = updates.leadName.trim();
    if (updates.capacity !== undefined) dept.capacity = parseInt(String(updates.capacity), 10);
    if (updates.status) dept.status = updates.status;
    if (updates.description !== undefined) dept.description = updates.description.trim();

    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE_DEPT",
      "Department",
      deptId,
      `Updated settings for department "${dept.name}"`
    );

    this.save();
    return dept;
  }

  deleteDepartment(deptId: string): boolean {
    const dept = this.getDepartmentById(deptId);
    if (!dept) throw new Error("Department not found");

    const deptName = dept.name;
    this.data.departments = this.data.departments.filter((d) => d.id !== deptId);
    if (this.data.departmentMembers) {
      this.data.departmentMembers = this.data.departmentMembers.filter((dm) => dm.deptId !== deptId);
    }

    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE_DEPT",
      "Department",
      deptId,
      `Deprovisioned department "${deptName}" and reallocated roster`
    );

    this.save();
    return true;
  }

  // --- Department Members ---
  getDepartmentMembers(deptId: string | null = null): DepartmentMemberWithUser[] {
    if (!this.data.departmentMembers) this.data.departmentMembers = [];
    const list = deptId
      ? this.data.departmentMembers.filter((dm) => dm.deptId === deptId)
      : this.data.departmentMembers;

    return list.map((dm) => {
      const user = this.getUserById(dm.userId) || { name: "Unknown User", email: "", platformRole: "Staff" };
      return { ...dm, user };
    });
  }

  addDepartmentMember(
    deptId: string,
    userId: string,
    deptRole = "Staff Specialist",
    shift = "Standard Day (09:00 - 18:00)"
  ): DepartmentMember {
    if (!this.data.departmentMembers) this.data.departmentMembers = [];
    const existing = this.data.departmentMembers.find((dm) => dm.deptId === deptId && dm.userId === userId);
    if (existing) {
      existing.deptRole = deptRole;
      existing.shift = shift;
      this.save();
      return existing;
    }

    const id = "dm_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 6);
    const newAssignment: DepartmentMember = {
      id,
      deptId,
      userId,
      deptRole,
      shift,
      status: "On Duty",
    };

    this.data.departmentMembers.push(newAssignment);

    const user = this.getUserById(userId);
    const dept = this.getDepartmentById(deptId);
    this.addAuditLog(
      this.data.currentUser.name,
      "ASSIGN_DEPT_MEMBER",
      "Department Member",
      id,
      `Assigned ${user ? user.name : userId} to ${dept ? dept.name : deptId} as ${deptRole}`
    );

    this.save();
    return newAssignment;
  }

  removeDepartmentMember(memberId: string): boolean {
    if (!this.data.departmentMembers) return false;
    const member = this.data.departmentMembers.find((m) => m.id === memberId);
    if (!member) return false;

    const user = this.getUserById(member.userId);
    const dept = this.getDepartmentById(member.deptId);

    this.data.departmentMembers = this.data.departmentMembers.filter((m) => m.id !== memberId);
    this.addAuditLog(
      this.data.currentUser.name,
      "REMOVE_DEPT_MEMBER",
      "Department Member",
      memberId,
      `Removed ${user ? user.name : "Member"} from ${dept ? dept.name : "Department"}`
    );

    this.save();
    return true;
  }

  // --- Member Workspace Tasks & Activity ---
  getMemberTasks(userId: string | null = null): MemberTask[] {
    if (!this.data.memberTasks) this.data.memberTasks = [];
    if (userId) {
      return this.data.memberTasks.filter((t) => t.userId === userId);
    }
    return [...this.data.memberTasks];
  }

  getTasksByDepartment(deptId: string): MemberTask[] {
    if (!this.data.memberTasks) this.data.memberTasks = [];
    return this.data.memberTasks.filter((t) => t.deptId === deptId);
  }

  toggleTaskStatus(taskId: string): MemberTask | null {
    if (!this.data.memberTasks) return null;
    const task = this.data.memberTasks.find((t) => t.id === taskId);
    if (!task) return null;

    task.status = task.status === "Completed" ? "In Progress" : "Completed";
    this.addMemberActivity(
      task.userId,
      task.status === "Completed" ? "Task Completed" : "Task Reopened",
      `Marked task "${task.title}" as ${task.status}`,
      "task"
    );

    this.save();
    return task;
  }

  createMemberTask(
    userId: string,
    deptId: string,
    title: string,
    priority = "Normal",
    dueTime = "Today",
    category = "Operations"
  ): MemberTask {
    if (!this.data.memberTasks) this.data.memberTasks = [];
    const id = "tsk_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 6);
    const newTask: MemberTask = {
      id,
      userId,
      deptId,
      title: title.trim(),
      priority,
      dueTime,
      category,
      status: "Pending",
    };
    this.data.memberTasks.unshift(newTask);

    this.addMemberActivity(
      userId,
      "New Task Assigned",
      `Assigned task: "${newTask.title}" [${priority} Priority]`,
      "task"
    );

    this.save();
    return newTask;
  }

  getMemberActivities(userId: string): MemberActivity[] {
    if (!this.data.memberActivity) this.data.memberActivity = [];
    return this.data.memberActivity.filter((a) => a.userId === userId);
  }

  addMemberActivity(userId: string, title: string, description: string, type = "general"): MemberActivity {
    if (!this.data.memberActivity) this.data.memberActivity = [];
    const pad = (n: number) => String(n).padStart(2, "0");
    const now = new Date();
    const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const newActivity: MemberActivity = {
      id: "act_" + Date.now().toString(36),
      userId,
      title,
      description,
      timestamp: `Today, ${timeStr}`,
      type,
    };
    this.data.memberActivity.unshift(newActivity);
    if (this.data.memberActivity.length > 50) this.data.memberActivity.pop();
    this.save();
    return newActivity;
  }

  // --- Operational Files & Deliverables ---
  getOperationalFiles(officeId: string | null = null, type: string | null = null): OperationalFile[] {
    if (!this.data.operationalFiles) this.data.operationalFiles = [];
    return this.data.operationalFiles.filter((f) => {
      const matchOffice = !officeId || f.officeId === officeId;
      const matchType = !type || type === "all" || f.type === type;
      return matchOffice && matchType;
    });
  }

  getOperationalFileById(fileId: string): OperationalFile | null {
    if (!this.data.operationalFiles) this.data.operationalFiles = [];
    return this.data.operationalFiles.find((f) => f.id === fileId) || null;
  }

  getPremadeDeliverables(): PremadeDeliverable[] {
    if (!this.data.premadeDeliverables) this.data.premadeDeliverables = [];
    return clone(this.data.premadeDeliverables);
  }

  // --- Invoice Templates ---
  getInvoiceTemplates(officeId: string | null = null): InvoiceTemplate[] {
    if (!this.data.invoiceTemplates) this.data.invoiceTemplates = [];
    const list = officeId
      ? this.data.invoiceTemplates.filter((t) => t.officeId === officeId)
      : this.data.invoiceTemplates;
    return clone(list);
  }

  getInvoiceTemplateById(templateId: string): InvoiceTemplate | null {
    if (!this.data.invoiceTemplates) this.data.invoiceTemplates = [];
    const found = this.data.invoiceTemplates.find((t) => t.id === templateId);
    return found ? clone(found) : null;
  }

  createInvoiceTemplate(officeId: string, templateData: Partial<InvoiceTemplate>): InvoiceTemplate {
    if (!this.data.invoiceTemplates) this.data.invoiceTemplates = [];
    const office = this.getOfficeById(officeId);
    const tenantId = office ? office.tenantId : "ten_sst";
    const id = "tpl_" + Date.now().toString(36) + "_" + Math.random().toString(36).substring(2, 6);

    const count = this.data.invoiceTemplates.filter((t) => t.officeId === officeId).length + 1;
    const prefix = office ? office.name.substring(0, 3).toUpperCase() : "OFF";
    const code = templateData.code || `SST-${prefix}-INV-${String(count).padStart(2, "0")}`;

    if (templateData.isDefault) {
      this.data.invoiceTemplates.forEach((t) => {
        if (t.officeId === officeId) t.isDefault = false;
      });
    }

    const newTemplate: InvoiceTemplate = {
      id,
      officeId,
      tenantId,
      name: templateData.name || "Untitled Invoice Template",
      type: templateData.type,
      description: templateData.description,
      code,
      tag: templateData.tag,
      status: templateData.status || "Active",
      isDefault: Boolean(templateData.isDefault),
      currency: templateData.currency || "USD",
      currencySymbol: templateData.currencySymbol || "$",
      clientName: templateData.clientName || "",
      clientCode: templateData.clientCode || "",
      billingTerms: templateData.billingTerms || "Net 30",
      sourceFileId: templateData.sourceFileId ?? null,
      sourceFileType: templateData.sourceFileType ?? null,
      createdAt: new Date().toISOString().split("T")[0],
      updatedAt: new Date().toISOString().split("T")[0],
      headerFields: templateData.headerFields ? clone(templateData.headerFields) : undefined,
      headerGrid: templateData.headerGrid ? clone(templateData.headerGrid) : undefined,
      globalConstants: templateData.globalConstants || {
        BASE_VAT: 0.15,
        PORT_SURCHARGE: 0.05,
        DOLLAR_RATE: 120.5,
      },
      localConstants: templateData.localConstants || { SETUP_FEE: 250.0 },
      sections: templateData.sections || [
        {
          id: "sec_1",
          title: "Section 1: General Deliverables",
          rows: [{ id: "r1", token: "ITEM_1", name: "Primary Operational Service", equation: "1000.00" }],
          subtotal: { token: "SEC1_TOTAL", label: "Section Total", equation: "= ITEM_1" },
        },
      ],
      grandTotal: templateData.grandTotal || {
        token: "GRAND_TOTAL",
        label: "*** GRAND TOTAL (Balance Due)",
        equation: "= SEC1_TOTAL * (1 + BASE_VAT)",
      },
    };

    this.data.invoiceTemplates.unshift(newTemplate);
    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE_TEMPLATE",
      "Invoice Template",
      newTemplate.id,
      `Created invoice template "${newTemplate.name}" (${newTemplate.code}) for office ${office ? office.name : officeId}`
    );
    this.save();
    return clone(newTemplate);
  }

  updateInvoiceTemplate(id: string, templateData: Partial<InvoiceTemplate>): InvoiceTemplate {
    if (!this.data.invoiceTemplates) this.data.invoiceTemplates = [];
    const idx = this.data.invoiceTemplates.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error(`Invoice template ${id} not found.`);

    const existing = this.data.invoiceTemplates[idx];
    const officeId = existing.officeId;

    if (templateData.isDefault && !existing.isDefault) {
      this.data.invoiceTemplates.forEach((t) => {
        if (t.officeId === officeId && t.id !== id) t.isDefault = false;
      });
    }

    const updated: InvoiceTemplate = {
      ...existing,
      ...templateData,
      id,
      officeId,
      updatedAt: new Date().toISOString().split("T")[0],
    };

    this.data.invoiceTemplates[idx] = updated;
    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE_TEMPLATE",
      "Invoice Template",
      id,
      `Updated invoice template "${updated.name}" (${updated.code})`
    );
    this.save();
    return clone(updated);
  }

  duplicateInvoiceTemplate(id: string): InvoiceTemplate {
    const original = this.getInvoiceTemplateById(id);
    if (!original) throw new Error(`Invoice template ${id} not found.`);

    const count = this.data.invoiceTemplates.filter((t) => t.officeId === original.officeId).length + 1;
    const clonedData = clone(original);
    clonedData.name = `${original.name} (Copy)`;
    clonedData.code = `${original.code}-CPY${count}`;
    clonedData.isDefault = false;

    return this.createInvoiceTemplate(original.officeId, clonedData);
  }

  deleteInvoiceTemplate(id: string): boolean {
    if (!this.data.invoiceTemplates) return false;
    const idx = this.data.invoiceTemplates.findIndex((t) => t.id === id);
    if (idx === -1) return false;

    const removed = this.data.invoiceTemplates.splice(idx, 1)[0];
    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE_TEMPLATE",
      "Invoice Template",
      id,
      `Deleted invoice template "${removed.name}" (${removed.code})`
    );
    this.save();
    return true;
  }

  archiveInvoiceTemplate(id: string): InvoiceTemplate {
    const updated = this.updateInvoiceTemplate(id, { status: "Archived" });
    this.addAuditLog(
      this.data.currentUser.name,
      "ARCHIVE_TEMPLATE",
      "Invoice Template",
      id,
      `Archived invoice template "${updated.name}" (${updated.code})`
    );
    return updated;
  }

  unarchiveInvoiceTemplate(id: string): InvoiceTemplate {
    const updated = this.updateInvoiceTemplate(id, { status: "Active" });
    this.addAuditLog(
      this.data.currentUser.name,
      "UNARCHIVE_TEMPLATE",
      "Invoice Template",
      id,
      `Restored invoice template "${updated.name}" (${updated.code}) to active status`
    );
    return updated;
  }

  setDefaultInvoiceTemplate(officeId: string, id: string): void {
    if (!this.data.invoiceTemplates) return;
    this.data.invoiceTemplates.forEach((t) => {
      if (t.officeId === officeId) {
        t.isDefault = t.id === id;
      }
    });
    this.addAuditLog(
      this.data.currentUser.name,
      "SET_DEFAULT_TEMPLATE",
      "Invoice Template",
      id,
      `Set invoice template ${id} as default for office ${officeId}`
    );
    this.save();
  }

  // --- Subscription Plans & Entitlements ---
  getSubscriptionPlans(): SubscriptionPlan[] {
    if (!this.data.subscriptionPlans || this.data.subscriptionPlans.length === 0) {
      this.data.subscriptionPlans = clone(DEFAULT_DATA.subscriptionPlans || []);
      this.save();
    }
    return clone(this.data.subscriptionPlans);
  }

  getSubscriptionPlan(planIdOrKey: string): SubscriptionPlan | null {
    const plans = this.getSubscriptionPlans();
    const target = (planIdOrKey || "").toLowerCase();
    return plans.find((p) => p.id === planIdOrKey || p.key.toLowerCase() === target) || null;
  }

  createSubscriptionPlan(planData: CreateSubscriptionPlanInput): SubscriptionPlan {
    if (!this.data.subscriptionPlans || this.data.subscriptionPlans.length === 0) {
      this.data.subscriptionPlans = clone(DEFAULT_DATA.subscriptionPlans || []);
    }

    const name = (planData?.name ? String(planData.name) : "").trim();
    if (!name) {
      throw new Error("Tier name is required.");
    }

    const key = (planData.key ? String(planData.key) : name).trim();
    const duplicate = this.data.subscriptionPlans.some(
      (p) =>
        p.key.toLowerCase() === key.toLowerCase() || p.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`A subscription tier named "${name}" already exists.`);
    }

    const slug =
      key
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "custom";
    let id = `plan_custom_${slug}`;
    if (this.data.subscriptionPlans.some((p) => p.id === id)) {
      id = `${id}_${Date.now().toString(36)}`;
    }

    const baselineEntitlements =
      (DEFAULT_DATA.subscriptionPlans && DEFAULT_DATA.subscriptionPlans[0]?.entitlements) || [];
    const entitlements =
      Array.isArray(planData.entitlements) && planData.entitlements.length > 0
        ? planData.entitlements
            .map((e) => ({
              name: String(e?.name || "").trim(),
              included: Boolean(e?.included),
            }))
            .filter((e) => e.name)
        : baselineEntitlements.map((e) => ({ name: e.name, included: false }));

    const newPlan: SubscriptionPlan = {
      id,
      key,
      name,
      tagline: (planData.tagline || "").trim(),
      badge: (planData.badge !== undefined ? String(planData.badge) : "Custom Tier").trim(),
      accentColor: normalizePlanHexColor(planData.accentColor),
      currency: normalizePlanCurrency(planData.currency),
      monthlyPrice: Math.max(0, Number(planData.monthlyPrice) || 0),
      annualPrice: Math.max(0, Number(planData.annualPrice) || 0),
      isPopular: Boolean(planData.isPopular),
      isCustom: true,
      auditRetention: (planData.auditRetention || "1 Year").trim(),
      supportSla: (planData.supportSla || "4h Priority").trim(),
      quotas: {
        offices: Math.max(1, parseInt(String(planData.quotas?.offices ?? 10), 10) || 10),
        staff: Math.max(1, parseInt(String(planData.quotas?.staff ?? 50), 10) || 50),
        clients: Math.max(1, parseInt(String(planData.quotas?.clients ?? 500), 10) || 500),
        storageGB: Math.max(1, parseInt(String(planData.quotas?.storageGB ?? 250), 10) || 250),
        invoicesPerMonth: Math.max(
          1,
          parseInt(String(planData.quotas?.invoicesPerMonth ?? 2500), 10) || 2500
        ),
      },
      entitlements,
    };

    // Single "Best Choice" spotlight: demote other tiers if this new tier is marked popular
    if (newPlan.isPopular) {
      this.data.subscriptionPlans.forEach((p) => {
        p.isPopular = false;
        if (p.badge === "Most Popular" || p.badge === "Best Choice") {
          p.badge = "";
        }
      });
    }

    this.data.subscriptionPlans.push(newPlan);
    this.addAuditLog(
      this.data.currentUser?.name || "Platform Admin",
      "CREATE_SUBSCRIPTION_PLAN",
      "Subscription Plan",
      id,
      `Created custom subscription tier "${name}" ($${newPlan.monthlyPrice}/mo)`
    );
    this.save();
    return clone(newPlan);
  }

  updateSubscriptionPlan(
    planId: string,
    updates: UpdateSubscriptionPlanInput
  ): SubscriptionPlan | null {
    if (!this.data.subscriptionPlans || this.data.subscriptionPlans.length === 0) {
      this.data.subscriptionPlans = clone(DEFAULT_DATA.subscriptionPlans || []);
    }
    const target = (planId || "").toLowerCase();
    const idx = this.data.subscriptionPlans.findIndex(
      (p) => p.id === planId || p.key.toLowerCase() === target
    );
    if (idx === -1) return null;

    const old = this.data.subscriptionPlans[idx];
    const nextUpdates: UpdateSubscriptionPlanInput = { ...updates };

    if (old.isCustom && typeof nextUpdates.name === "string") {
      const trimmedName = nextUpdates.name.trim();
      if (!trimmedName) {
        throw new Error("Tier name is required.");
      }
      const nextKey = (nextUpdates.key ? String(nextUpdates.key) : trimmedName).trim();
      const collision = this.data.subscriptionPlans.some(
        (p, i) =>
          i !== idx &&
          (p.key.toLowerCase() === nextKey.toLowerCase() ||
            p.name.toLowerCase() === trimmedName.toLowerCase())
      );
      if (collision) {
        throw new Error(`Another subscription tier named "${trimmedName}" already exists.`);
      }
      nextUpdates.name = trimmedName;
      nextUpdates.key = nextKey;

      if (old.key.toLowerCase() !== nextKey.toLowerCase() && Array.isArray(this.data.tenants)) {
        this.data.tenants.forEach((t) => {
          if ((t.plan || "").toLowerCase() === old.key.toLowerCase()) {
            t.plan = nextKey;
          }
        });
      }
    } else {
      delete nextUpdates.name;
      delete nextUpdates.key;
    }

    if (nextUpdates.accentColor !== undefined) {
      nextUpdates.accentColor = normalizePlanHexColor(nextUpdates.accentColor);
    }
    if (nextUpdates.currency !== undefined) {
      nextUpdates.currency = normalizePlanCurrency(nextUpdates.currency);
    }

    // Single "Best Choice" spotlight: demote all other tiers when this tier is promoted
    if (nextUpdates.isPopular === true) {
      this.data.subscriptionPlans.forEach((p, i) => {
        if (i !== idx) {
          p.isPopular = false;
          if (p.badge === "Most Popular" || p.badge === "Best Choice") {
            p.badge = "";
          }
        }
      });
    }

    this.data.subscriptionPlans[idx] = {
      ...old,
      ...nextUpdates,
      quotas: {
        ...old.quotas,
        ...(nextUpdates.quotas || {}),
      },
      entitlements: Array.isArray(nextUpdates.entitlements)
        ? nextUpdates.entitlements
        : old.entitlements,
    };

    this.addAuditLog(
      this.data.currentUser?.name || "Platform Admin",
      "UPDATE_SUBSCRIPTION_PLAN",
      "Subscription Plan",
      old.id,
      `Updated pricing and entitlement configuration for plan "${this.data.subscriptionPlans[idx].name}"`
    );
    this.save();
    return clone(this.data.subscriptionPlans[idx]);
  }

  deleteSubscriptionPlan(
    planIdOrKey: string,
    fallbackPlanKey: string | null = null
  ): DeleteSubscriptionPlanResult | null {
    if (!this.data.subscriptionPlans || this.data.subscriptionPlans.length === 0) {
      this.data.subscriptionPlans = clone(DEFAULT_DATA.subscriptionPlans || []);
    }
    const needle = (planIdOrKey || "").toLowerCase();
    const idx = this.data.subscriptionPlans.findIndex(
      (p) => p.id === planIdOrKey || p.key.toLowerCase() === needle
    );
    if (idx === -1) return null;

    const target = this.data.subscriptionPlans[idx];
    if (!target.isCustom) {
      throw new Error(
        "Built-in subscription tiers cannot be removed. Use Reset Defaults to restore baseline pricing."
      );
    }

    this.data.subscriptionPlans.splice(idx, 1);

    const remaining = this.data.subscriptionPlans;
    let resolvedFallback: string | null = null;
    if (fallbackPlanKey) {
      const fbLower = String(fallbackPlanKey).toLowerCase();
      const match = remaining.find(
        (p) => p.key.toLowerCase() === fbLower || p.id === fallbackPlanKey
      );
      if (match) resolvedFallback = match.key;
    }
    if (!resolvedFallback) {
      const enterprisePlan = remaining.find((p) => p.key.toLowerCase() === "enterprise");
      resolvedFallback = enterprisePlan
        ? enterprisePlan.key
        : remaining[0]
          ? remaining[0].key
          : "Enterprise";
    }

    let reassignedCount = 0;
    if (Array.isArray(this.data.tenants)) {
      this.data.tenants.forEach((t) => {
        if ((t.plan || "").toLowerCase() === target.key.toLowerCase()) {
          t.plan = resolvedFallback as string;
          reassignedCount += 1;
        }
      });
    }

    this.addAuditLog(
      this.data.currentUser?.name || "Platform Admin",
      "DELETE_SUBSCRIPTION_PLAN",
      "Subscription Plan",
      target.id,
      `Removed custom subscription tier "${target.name}"${reassignedCount > 0 ? ` and reassigned ${reassignedCount} tenant(s) to ${resolvedFallback}` : ""}`
    );
    this.save();
    return {
      deleted: clone(target),
      reassignedCount,
      fallbackPlanKey: resolvedFallback,
    };
  }

  /**
   * Restores the built-in plans and deletes every custom plan. Tenants on a deleted custom plan
   * move to Enterprise (or the first built-in plan); other tenants keep their plan.
   */
  resetSubscriptionPlans(): SubscriptionPlan[] {
    const previous = this.data.subscriptionPlans || [];
    this.data.subscriptionPlans = clone(DEFAULT_DATA.subscriptionPlans || []);
    const builtInKeys = new Set(this.data.subscriptionPlans.map((p) => p.key.toLowerCase()));
    const deletedKeys = new Set(
      previous.map((p) => p.key.toLowerCase()).filter((key) => !builtInKeys.has(key))
    );
    const fallbackKey =
      this.data.subscriptionPlans.find((p) => p.key.toLowerCase() === "enterprise")?.key ||
      this.data.subscriptionPlans[0]?.key ||
      "Enterprise";
    let reassignedCount = 0;
    (this.data.tenants || []).forEach((t) => {
      if (deletedKeys.has((t.plan || "").toLowerCase())) {
        t.plan = fallbackKey;
        reassignedCount += 1;
      }
    });
    this.addAuditLog(
      this.data.currentUser?.name || "Platform Admin",
      "RESET_SUBSCRIPTION_PLANS",
      "Subscription Plan",
      "all",
      `Reset all subscription plans and pricing tiers to factory defaults${reassignedCount > 0 ? ` and moved ${reassignedCount} tenant(s) to ${fallbackKey}` : ""}`
    );
    this.save();
    return clone(this.data.subscriptionPlans);
  }

  // --- Qrew Account Hub, Sub-Platform Slugs & Demo Auth ---
  getTenantSlug(tenant: Pick<Tenant, "id" | "name" | "slug">): string {
    if (tenant.slug && tenant.slug.trim()) return tenant.slug.trim().toLowerCase();
    if (tenant.id === "ten_sst") return "sst";
    if (tenant.id === "ten_apex") return "apex";
    if (tenant.id === "ten_meridian") return "meridian-group";
    return slugifyTenantName(tenant.name) || tenant.id;
  }

  getTenantBySlug(slug: string): TenantWithDetails | null {
    const normalized = slugifyTenantName(slug || "");
    if (!normalized) return null;
    const match = this.data.tenants.find(
      (t) => this.getTenantSlug(t) === normalized || t.id.toLowerCase() === normalized
    );
    return match ? this.getTenantById(match.id) : null;
  }

  getAccountHolderUser(): User {
    const current = this.data.currentUser;
    if (current && current.platformRole !== "Platform Owner") {
      const matched = this.data.users.find(
        (u) => u.id === current.id || u.email.toLowerCase() === current.email.toLowerCase()
      );
      if (matched) return matched;
      return {
        id: current.id,
        name: current.name,
        email: current.email,
        platformRole: current.platformRole,
        status: "Active",
        createdAt: new Date().toISOString().split("T")[0],
      };
    }
    return (
      this.data.users.find((u) => u.id === "usr_rafiq_account") ||
      this.data.users.find((u) => u.platformRole === "Platform User") ||
      this.data.users[0]
    );
  }

  getTenantsForAccount(userId?: string | null, email?: string | null): TenantWithCounts[] {
    const holder =
      (userId && this.data.users.find((u) => u.id === userId)) ||
      (email && this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase())) ||
      this.getAccountHolderUser();

    const holderEmail = holder?.email?.toLowerCase() || "";
    const memberTenantIds = new Set(
      this.data.tenantMembers
        .filter((tm) => tm.userId === holder?.id)
        .map((tm) => tm.tenantId)
    );

    return this.getTenants().filter((t) => {
      if (t.qrewAccountUserId && holder && t.qrewAccountUserId === holder.id) return true;
      if (holderEmail && t.ownerEmail.toLowerCase() === holderEmail) return true;
      return memberTenantIds.has(t.id);
    });
  }

  createTenantFromAccountHub({
    name,
    slug,
    ownerName,
    ownerEmail,
    userId,
  }: {
    name: string;
    slug?: string;
    ownerName?: string;
    ownerEmail?: string;
    userId?: string;
  }): Tenant {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      throw new Error("Tenant name must be at least 2 characters.");
    }
    const cleanSlug = slugifyTenantName(slug?.trim() || cleanName);
    if (!cleanSlug || cleanSlug.length < 2) {
      throw new Error("Tenant slug must contain at least 2 letters or numbers.");
    }
    if (this.data.tenants.some((t) => this.getTenantSlug(t) === cleanSlug)) {
      throw new Error(`A sub-platform with slug "/t/${cleanSlug}" already exists.`);
    }

    const holder =
      (userId && this.data.users.find((u) => u.id === userId)) || this.getAccountHolderUser();
    const resolvedOwnerName = ownerName?.trim() || holder?.name || "Account Owner";
    const resolvedOwnerEmail = ownerEmail?.trim() || holder?.email || "owner@qrew.io";

    const created = this.createTenant({
      name: cleanName,
      ownerName: resolvedOwnerName,
      ownerEmail: resolvedOwnerEmail,
      plan: "Enterprise",
      status: "Active",
    });

    created.slug = cleanSlug;
    created.domain = `${cleanSlug}.qrew.com`;
    created.qrewAccountUserId = holder?.id;
    this.save();
    return created;
  }

  registerDemoUser({ name, email }: { name: string; email: string }): User {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (cleanName.length < 2) {
      throw new Error("Please enter your full name (at least 2 characters).");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Please enter a valid email address.");
    }
    const existing = this.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      throw new Error("An account with this email already exists. Please sign in instead.");
    }

    const newUser: User = {
      id: "usr_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000),
      name: cleanName,
      email: cleanEmail,
      platformRole: "Platform User",
      status: "Active",
      createdAt: new Date().toISOString().split("T")[0],
    };

    this.data.users.unshift(newUser);
    this.data.currentUser = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      platformRole: newUser.platformRole,
      avatar: newUser.name.charAt(0).toUpperCase(),
    };

    this.addAuditLog(
      newUser.name,
      "SIGN_UP",
      "Qrew Account",
      newUser.id,
      `Created Qrew Account for "${newUser.name}" (${newUser.email})`
    );
    this.save();
    return newUser;
  }

  signInDemoUser({
    email,
    fallbackName,
    fallbackRole,
  }: {
    email: string;
    fallbackName?: string;
    fallbackRole?: string;
  }): User {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error("Please enter a valid email address.");
    }

    let user = this.data.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      const derivedName =
        fallbackName?.trim() ||
        cleanEmail
          .split("@")[0]
          .replace(/[._-]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
      user = {
        id: "usr_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 1000),
        name: derivedName,
        email: cleanEmail,
        platformRole: fallbackRole || "Platform User",
        status: "Active",
        createdAt: new Date().toISOString().split("T")[0],
      };
      this.data.users.unshift(user);
    }

    this.data.currentUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      platformRole: user.platformRole,
      avatar: user.name.charAt(0).toUpperCase(),
    };
    this.save();
    return user;
  }

  // --- Tenant Studio Roles (JSON Permission Catalog) ---
  getTenantStudioRoles(tenantId: string): TenantStudioRole[] {
    if (!this.data.tenantStudioRoles || this.data.tenantStudioRoles.length === 0) {
      this.data.tenantStudioRoles = clone(DEFAULT_DATA.tenantStudioRoles || []);
    }
    return this.data.tenantStudioRoles
      .filter((r) => r.isSystem || r.tenantId === null || r.tenantId === tenantId)
      .map((r) => clone(r));
  }

  createTenantStudioRole(
    tenantId: string,
    input: {
      name: string;
      key: string;
      color: string;
      scopeType: "tenant" | "office";
      officeId?: string | null;
      permissions: readonly string[];
    }
  ): TenantStudioRole {
    if (!this.data.tenantStudioRoles) {
      this.data.tenantStudioRoles = clone(DEFAULT_DATA.tenantStudioRoles || []);
    }
    const cleanName = input.name.trim();
    const cleanKey = input.key.trim().toLowerCase();
    if (cleanName.length < 2 || cleanKey.length < 2) {
      throw new Error("Role name and role key must each be at least 2 characters.");
    }
    if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(cleanKey)) {
      throw new Error("Role key must contain lowercase letters, numbers, hyphens, or underscores.");
    }
    const scopedExisting = this.getTenantStudioRoles(tenantId);
    if (scopedExisting.some((r) => r.key.toLowerCase() === cleanKey)) {
      throw new Error(`A role with key "${cleanKey}" already exists.`);
    }

    const created: TenantStudioRole = {
      id: "role-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1000),
      tenantId,
      officeId: input.scopeType === "office" && input.officeId ? input.officeId : null,
      scopeType: input.scopeType,
      key: cleanKey,
      name: cleanName,
      color: (input.color || "#5865f2").toLowerCase(),
      isSystem: false,
      permissions: [...new Set(input.permissions)],
      createdAt: new Date().toISOString(),
    };

    this.data.tenantStudioRoles = [created, ...this.data.tenantStudioRoles];
    this.addAuditLog(
      this.data.currentUser.name,
      "CREATE",
      "Tenant Role",
      tenantId,
      `Created custom role "${created.name}" (${created.key}) with ${created.permissions.length} permission(s)`
    );
    this.save();
    return clone(created);
  }

  updateTenantStudioRole(
    tenantId: string,
    roleId: string,
    patch: {
      name?: string;
      color?: string;
      permissions?: readonly string[];
    }
  ): TenantStudioRole | null {
    if (!this.data.tenantStudioRoles) {
      this.data.tenantStudioRoles = clone(DEFAULT_DATA.tenantStudioRoles || []);
    }
    const idx = this.data.tenantStudioRoles.findIndex(
      (r) => r.id === roleId && (r.tenantId === null || r.tenantId === tenantId)
    );
    if (idx === -1) return null;
    const existing = this.data.tenantStudioRoles[idx];
    if (existing.isSystem) {
      throw new Error("System preset roles are read-only.");
    }

    const oldName = existing.name;
    const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
    if (nextName.length < 2) {
      throw new Error("Role name must be at least 2 characters.");
    }

    const updated: TenantStudioRole = {
      ...existing,
      name: nextName,
      color: patch.color !== undefined ? patch.color.toLowerCase() : existing.color,
      permissions:
        patch.permissions !== undefined ? [...new Set(patch.permissions)] : existing.permissions,
    };

    this.data.tenantStudioRoles = this.data.tenantStudioRoles.map((r, i) =>
      i === idx ? updated : r
    );

    // Keep member assignments synchronized if the custom role was renamed
    if (oldName !== updated.name) {
      this.data.tenantMembers.forEach((tm) => {
        if (tm.tenantId === tenantId && tm.tenantRole === oldName) {
          tm.tenantRole = updated.name;
        }
      });
    }

    this.addAuditLog(
      this.data.currentUser.name,
      "UPDATE",
      "Tenant Role",
      tenantId,
      `Updated custom role "${updated.name}" (${updated.permissions.length} permission(s))`
    );
    this.save();
    return clone(updated);
  }

  deleteTenantStudioRole(tenantId: string, roleId: string): boolean {
    if (!this.data.tenantStudioRoles) return false;
    const idx = this.data.tenantStudioRoles.findIndex(
      (r) => r.id === roleId && (r.tenantId === null || r.tenantId === tenantId)
    );
    if (idx === -1) return false;
    const target = this.data.tenantStudioRoles[idx];
    if (target.isSystem) {
      throw new Error("System preset roles cannot be deleted.");
    }

    this.data.tenantStudioRoles = this.data.tenantStudioRoles.filter((_, i) => i !== idx);
    this.addAuditLog(
      this.data.currentUser.name,
      "DELETE",
      "Tenant Role",
      tenantId,
      `Deleted custom role "${target.name}"`
    );
    this.save();
    return true;
  }

  getAssignableTenantRoles(tenantId: string): Array<{
    name: string;
    isCustom: boolean;
    color?: string | null;
    scopeType: string;
  }> {
    const builtIns = [
      { name: "Tenant Member", isCustom: false, color: null, scopeType: "tenant" },
      { name: "Tenant Manager", isCustom: false, color: null, scopeType: "tenant" },
      { name: "Tenant Admin", isCustom: false, color: null, scopeType: "tenant" },
    ];
    const builtInNames = new Set(builtIns.map((b) => b.name.toLowerCase()));

    const customRoles = this.getTenantStudioRoles(tenantId)
      .filter((r) => !r.isSystem && !builtInNames.has(r.name.toLowerCase()))
      .map((r) => ({
        name: r.name,
        isCustom: true,
        color: r.color,
        scopeType: r.scopeType,
      }));

    return [...builtIns, ...customRoles];
  }
}
