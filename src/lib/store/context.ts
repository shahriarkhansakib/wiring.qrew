import type {
  AuditLogEntry,
  OfficeWithDetails,
  PlatformStateData,
  Tenant,
  TenantWithCounts,
  TenantWithDetails,
  UserDetails,
} from "../types";

export function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface StoreContext {
  readonly data: PlatformStateData;
  save: () => void;
  addAuditLog: (
    actor: string | undefined,
    action: string,
    resourceType: string,
    resourceId: string,
    description: string,
  ) => AuditLogEntry;
  clone: <T>(value: T) => T;
  getTenants: () => TenantWithCounts[];
  getTenantById: (id?: string | null) => TenantWithDetails | null;
  getOfficeById: (officeId?: string | null) => OfficeWithDetails | null;
  getUserById: (userId?: string | null) => UserDetails | null;
  createTenant: (input: {
    name: string;
    ownerName: string;
    ownerEmail: string;
    plan?: string;
    status?: string;
  }) => Tenant;
}
