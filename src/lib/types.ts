import type { OfficeWorkspaceConfig } from "./office-sections-config";
import type { OfficeSlug, TenantSlug } from "./slugs";

export type WorkspaceId =
  | "landing"
  | "tenant-landing"
  | "qrew-account"
  | "platform"
  | "super-admin"
  | "tenant"
  | "tenant-super-admin"
  | "office-config"
  | "office"
  | "office-admin"
  | "department"
  | "member"
  | "ui-components";

export type ThemeMode = "light" | "dark" | "system";
export type DensityMode = "comfortable" | "compact";

export type PlatformRole = "Platform Owner" | "Platform Admin" | "Platform User" | string;
export type TenantRole = "Tenant Admin" | "Tenant Manager" | "Tenant Member" | string;
export type OfficeRole = "Office Manager" | "Office Supervisor" | "Office Staff" | string;

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  platformRole: PlatformRole;
  avatar: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  platformRole: PlatformRole;
  status: string;
  createdAt: string;
}

export interface UserWithCounts extends User {
  tenantCount: number;
}

export interface Tenant {
  id: string;
  name: string;
  slug: TenantSlug;
  ownerName: string;
  ownerEmail: string;
  qrewAccountUserId?: string;
  phone?: string;
  address?: string;
  domain?: string;
  status: string;
  plan: string;
  createdAt: string;
}

export interface TenantWithCounts extends Tenant {
  officeCount: number;
  memberCount: number;
}

export interface Office {
  id: string;
  tenantId: string;
  name: string;
  slug: OfficeSlug;
  location: string;
  status: string;
  createdAt: string;
}

export interface OfficeWithCounts extends Office {
  staffCount: number;
}

export interface TenantMember {
  id: string;
  tenantId: string;
  userId: string;
  tenantRole: TenantRole;
  status: string;
  joinedAt: string;
}

export interface TenantMemberWithUser extends TenantMember {
  user: Pick<User, "id" | "name" | "email"> & Partial<User>;
}

export interface OfficeStaff {
  id: string;
  officeId: string;
  tenantId: string;
  userId: string;
  officeRole: OfficeRole;
  status: string;
  assignedAt: string;
}

export interface OfficeStaffWithUser extends OfficeStaff {
  user: Pick<User, "id" | "name" | "email"> & Partial<User>;
}

export interface OfficeWithDetails extends Office {
  tenant?: Tenant;
  staff: OfficeStaffWithUser[];
  staffCount: number;
}

export interface TenantWithDetails extends Tenant {
  offices: OfficeWithCounts[];
  members: TenantMemberWithUser[];
  officeCount: number;
  memberCount: number;
}

export interface UserTenantMembership extends TenantMember {
  tenantName: string;
}

export interface UserOfficeAssignment extends OfficeStaff {
  officeName: string;
  tenantName: string;
}

export interface UserDetails extends User {
  tenantMemberships: UserTenantMembership[];
  officeAssignments: UserOfficeAssignment[];
}

export interface Department {
  id: string;
  officeId: string;
  name: string;
  code: string;
  leadName: string;
  capacity: number;
  status: string;
  description: string;
  createdAt?: string;
}

export interface DepartmentMember {
  id: string;
  deptId: string;
  userId: string;
  deptRole: string;
  shift: string;
  status: string;
}

export interface DepartmentMemberWithUser extends DepartmentMember {
  user: {
    id?: string;
    name: string;
    email: string;
    platformRole?: string;
  };
}

export interface OfficeConfig {
  code: string;
  tier: string;
  floorArea: string;
  maxOccupancy: number;
  operatingHours: string;
  primaryContact: string;
  emergencyContact: string;
  shifts: string[];
  checkInGrace: string;
  accessControlMode: string;
  workspaceConfig?: OfficeWorkspaceConfig;
}

export interface MemberTask {
  id: string;
  userId: string;
  deptId: string;
  title: string;
  status: string;
  priority: string;
  dueTime: string;
  category: string;
}

export interface MemberActivity {
  id: string;
  userId: string;
  title: string;
  description: string;
  timestamp: string;
  type: string;
}

export interface RoleDefinition {
  id: string;
  key?: string;
  name: string;
  description: string;
  scopeType?: "platform" | "tenant" | "office" | string;
  isSystem?: boolean;
  color?: string;
  tenantId?: string;
  officeId?: string;
  permissions: string[];
}

export interface CreateOfficeRoleInput {
  name: string;
  description?: string;
  color?: string;
  tenantId?: string;
  officeId?: string;
  permissions?: string[];
}

export interface UpdateOfficeRoleInput {
  name?: string;
  description?: string;
  color?: string;
  permissions?: string[];
}

export type RoleStudioScopeType = "platform" | "tenant" | "office";

export interface TenantStudioRole {
  id: string;
  tenantId: string | null;
  officeId: string | null;
  scopeType: RoleStudioScopeType;
  key: string;
  name: string;
  color: string | null;
  isSystem: boolean;
  permissions: string[];
  createdAt: string;
}

export interface RolesByLevel {
  platform: RoleDefinition[];
  tenant: RoleDefinition[];
  office: RoleDefinition[];
  [key: string]: RoleDefinition[];
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  action: string;
  resourceType: string;
  resourceId: string;
  description: string;
  timestamp: string;
}

export interface OperationalDeliverable {
  name: string;
  token: string;
  equation: string;
}

export interface OperationalFile {
  id: string;
  type: "project" | "product" | string;
  fileCode: string;
  title: string;
  officeId: string;
  tenantId: string;
  clientName: string;
  clientCode: string;
  billingTerms: string;
  status: string;
  vesselName?: string;
  portCall?: string;
  terminal?: string;
  voyageNo?: string;
  grt?: number;
  nrt?: number;
  arrivalDate?: string;
  berthingDate?: string;
  departureDate?: string;
  scheduledDates?: string;
  sku?: string;
  baseUnitPrice?: number;
  stockOnHand?: string;
  defaultDeliverables: OperationalDeliverable[];
}

export interface PremadeDeliverable {
  token: string;
  name: string;
  equation: string;
  category: string;
}

export interface TemplateHeaderField {
  key: string;
  label: string;
  value: string;
}

export interface HeaderGridCell {
  id: string;
  row: number;
  col: number;
  colspan: number;
  rowspan: number;
  key?: string;
  label?: string;
  value?: string;
  empty?: boolean;
}

export interface HeaderGrid {
  colsCount: number;
  rowsCount: number;
  cells: HeaderGridCell[];
}

export interface TemplateRow {
  id: string;
  token: string;
  name: string;
  equation: string;
  sl?: number;
  editable?: string;
}

export interface TemplateCharge {
  id: string;
  token: string;
  name: string;
  equation: string;
  editable?: string;
}

export interface TemplateSection {
  id: string;
  title: string;
  color?: string;
  rows: TemplateRow[];
  charges?: TemplateCharge[];
  subtotal: {
    token: string;
    label: string;
    equation: string;
  };
}

export interface InvoiceTemplate {
  id: string;
  officeId: string;
  tenantId: string;
  name: string;
  type?: string;
  description?: string;
  code: string;
  tag?: string;
  status: string;
  isDefault: boolean;
  currency: string;
  currencySymbol: string;
  clientName?: string;
  clientCode?: string;
  billingTerms?: string;
  sourceFileId?: string | null;
  sourceFileType?: string | null;
  createdAt: string;
  updatedAt: string;
  headerFields?: TemplateHeaderField[];
  headerGrid?: HeaderGrid;
  globalConstants: Record<string, number>;
  localConstants: Record<string, number>;
  sections: TemplateSection[];
  grandTotal: {
    token: string;
    label: string;
    equation: string;
  };
}

export interface PlanQuotas {
  offices: number;
  staff: number;
  clients: number;
  storageGB: number;
  invoicesPerMonth: number;
}

export interface PlanEntitlement {
  name: string;
  included: boolean;
}

export interface SubscriptionPlan {
  id: string;
  key: string;
  name: string;
  tagline: string;
  badge: string;
  accentColor?: string;
  /** ISO 4217 code of both prices. Missing on plans saved before #16: read as USD. */
  currency?: string;
  /** Major units (49 = $49). The API converts to integer minor units (src/mocks/mappers.ts). */
  monthlyPrice: number;
  annualPrice: number;
  isPopular: boolean;
  isCustom: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas: PlanQuotas;
  entitlements: PlanEntitlement[];
}

export interface CreateSubscriptionPlanInput {
  key?: string;
  name: string;
  tagline?: string;
  badge?: string;
  accentColor?: string;
  currency?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  isPopular?: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas?: Partial<PlanQuotas>;
  entitlements?: PlanEntitlement[];
}

export interface UpdateSubscriptionPlanInput {
  key?: string;
  name?: string;
  tagline?: string;
  badge?: string;
  accentColor?: string;
  currency?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  isPopular?: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas?: Partial<PlanQuotas>;
  entitlements?: PlanEntitlement[];
}

export interface DeleteSubscriptionPlanResult {
  deleted: SubscriptionPlan;
  reassignedCount: number;
  fallbackPlanKey: string;
}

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
}

export interface PanelUserInfo {
  name: string;
  role: string;
  email: string;
  address: string;
  phone?: string;
  bio?: string;
  twoFactorEnabled?: boolean;
  avatar: string;
  avatarBg: string;
  photo?: string;
}

export interface ExpenseRecord {
  id: string;
  recordId: string;
  spentBy: string;
  category: string;
  amount: string;
  numericAmount: number;
  date: string;
  file: string;
  description: string;
  archived: boolean;
}

export interface DetailsModalEntry {
  title: string;
  status: string;
  entityType: string;
  createdAt: string;
  sectionTitle: string;
  subtable: Array<{
    fileName: string;
    status: string;
    arrivalDate: string;
    expenses: string;
  }>;
}

export type IconName =
  | "overview"
  | "table"
  | "tenants"
  | "offices"
  | "users"
  | "roles"
  | "audit"
  | "search"
  | "plus"
  | "edit"
  | "trash"
  | "close"
  | "chevronRight"
  | "chevronLeft"
  | "chevronDown"
  | "arrowRight"
  | "bell"
  | "menu"
  | "info"
  | "alert"
  | "power"
  | "pause"
  | "play"
  | "phone"
  | "check"
  | "refresh"
  | "reset"
  | "settings"
  | "building"
  | "department"
  | "file"
  | "dollar"
  | "shield"
  | "invoice"
  | "activity"
  | "layers"
  | "globe"
  | "folder"
  | "folderClosed"
  | "folderOpen"
  | "mapPin"
  | "building2"
  | "expand"
  | "collapse"
  | "moreHorizontal"
  | "moreVertical"
  | "archive"
  | "sun"
  | "moon"
  | "palette"
  | "eye"
  | "camera"
  | "grid"
  | "list"
  | "star"
  | "minus"
  | "qrewAccount"
  | "key"
  | "externalLink"
  | "upload"
  | "download"
  | "lock"
  | "filter"
  | "eyeOff";
