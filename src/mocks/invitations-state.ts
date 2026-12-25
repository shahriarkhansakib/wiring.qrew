import type { TenantInvitationDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { uuidV7 } from "@/lib/uuid-v7";

export interface MockInvitationRecord {
  dto: TenantInvitationDto;
  readonly token: string;
  readonly officeRoleName: string | null;
}

const storeInvitations = new WeakMap<DataStore, Map<string, MockInvitationRecord[]>>();

function getTenantBucket(db: DataStore, tenantId: string): MockInvitationRecord[] {
  let byTenant = storeInvitations.get(db);
  if (!byTenant) {
    byTenant = new Map();
    storeInvitations.set(db, byTenant);
  }
  let list = byTenant.get(tenantId);
  if (!list) {
    list = [];
    byTenant.set(tenantId, list);
  }
  return list;
}

export function listTenantInvitationRecords(db: DataStore, tenantId: string): MockInvitationRecord[] {
  return getTenantBucket(db, tenantId);
}

/** Sent by the office itself: a tenant's own invitation always carries a tenant role. */
export function isOfficeInvitation(record: MockInvitationRecord, officeId: string): boolean {
  return record.dto.officeId === officeId && record.dto.roleId === null;
}

export function listOfficeInvitationRecords(
  db: DataStore,
  tenantId: string,
  officeId: string
): MockInvitationRecord[] {
  return getTenantBucket(db, tenantId).filter((r) => isOfficeInvitation(r, officeId));
}

export function findInvitationById(
  db: DataStore,
  tenantId: string,
  invitationId: string
): MockInvitationRecord | undefined {
  return getTenantBucket(db, tenantId).find((r) => r.dto.id === invitationId);
}

export function findInvitationByToken(
  db: DataStore,
  tenantId: string,
  token: string
): MockInvitationRecord | undefined {
  return getTenantBucket(db, tenantId).find((r) => r.token === token);
}

export function findPendingTenantInvitationByEmail(
  db: DataStore,
  tenantId: string,
  normalizedEmail: string
): MockInvitationRecord | undefined {
  return getTenantBucket(db, tenantId).find(
    (r) =>
      r.dto.status === "pending" &&
      (r.dto.officeId === null || r.dto.roleId !== null) &&
      r.dto.email.trim().toLowerCase() === normalizedEmail
  );
}

export function findPendingOfficeInvitationByEmail(
  db: DataStore,
  tenantId: string,
  officeId: string,
  normalizedEmail: string
): MockInvitationRecord | undefined {
  return getTenantBucket(db, tenantId).find(
    (r) =>
      r.dto.status === "pending" &&
      isOfficeInvitation(r, officeId) &&
      r.dto.email.trim().toLowerCase() === normalizedEmail
  );
}

export function isInvitationExpired(dto: TenantInvitationDto, nowMs = Date.now()): boolean {
  return Date.parse(dto.expiresAt) <= nowMs;
}

export function addInvitationRecord(
  db: DataStore,
  dto: TenantInvitationDto,
  options?: { readonly token?: string; readonly officeRoleName?: string | null }
): MockInvitationRecord {
  const record: MockInvitationRecord = {
    dto,
    token: options?.token ?? `inv_${uuidV7()}`,
    officeRoleName: options?.officeRoleName ?? null,
  };
  getTenantBucket(db, dto.tenantId).unshift(record);
  return record;
}

export function revokeInvitationRecord(
  record: MockInvitationRecord,
  revokedAt = new Date().toISOString()
): TenantInvitationDto {
  record.dto = {
    ...record.dto,
    status: "revoked",
    revokedAt,
  };
  return record.dto;
}

export function acceptInvitationRecord(
  record: MockInvitationRecord,
  acceptedAt = new Date().toISOString()
): TenantInvitationDto {
  record.dto = {
    ...record.dto,
    status: "accepted",
    acceptedAt,
  };
  return record.dto;
}

/** Test helper: returns the invite token for a mock invitation id. */
export function getMockInvitationToken(
  db: DataStore,
  tenantId: string,
  invitationId: string
): string | undefined {
  return findInvitationById(db, tenantId, invitationId)?.token;
}
