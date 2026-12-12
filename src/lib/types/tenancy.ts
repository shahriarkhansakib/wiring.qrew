import type { OfficeSlug, TenantSlug } from "../slugs";
import type { OfficeRole, PlatformRole, TenantRole } from "./shared";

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
  customRoleIds?: string[];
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
  customRoleIds?: string[];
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
