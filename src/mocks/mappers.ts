import {
  TenantLifecycleStatusSchema,
  type PlatformTenantListItemDto,
  type PlatformTenantOfficeDto,
  type TenantLifecycleStatus,
} from "@/contracts";
import type { OfficeWithCounts, TenantWithCounts } from "@/lib/types";
import { legacyIdToUuid } from "./ids";

/**
 * DataStore records → contract DTOs. The rules here are what the real backend computes, so
 * they are spelled out:
 * - `lifecycleStatus` is the store's tenant status lower-cased; an unknown value reads as `active`.
 * - `status` (qrew1) is `suspended` only when the lifecycle is `suspended`, else `active`.
 * - office `status` is `archived` only when the store says "Archived", else `active`.
 * - dates become ISO 8601 (a date-only `2026-09-12` becomes midnight UTC).
 * - a missing slug is derived from the name.
 */

const EPOCH_ISO = new Date(0).toISOString();

export function toIsoTimestamp(value: string | undefined | null): string {
  if (!value) return EPOCH_ISO;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? EPOCH_ISO : parsed.toISOString();
}

export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "untitled";
}

export function toLifecycleStatus(status: string | undefined | null): TenantLifecycleStatus {
  const parsed = TenantLifecycleStatusSchema.safeParse((status ?? "").toLowerCase());
  return parsed.success ? parsed.data : "active";
}

export function toPlatformTenantListItem(tenant: TenantWithCounts): PlatformTenantListItemDto {
  const lifecycleStatus = toLifecycleStatus(tenant.status);
  return {
    id: legacyIdToUuid(tenant.id),
    name: tenant.name,
    slug: tenant.slug || slugify(tenant.name),
    status: lifecycleStatus === "suspended" ? "suspended" : "active",
    memberCount: tenant.memberCount,
    officeCount: tenant.officeCount,
    createdAt: toIsoTimestamp(tenant.createdAt),
    ownerName: tenant.ownerName ?? "",
    planKey: tenant.plan ?? "",
    lifecycleStatus,
  };
}

export function toPlatformTenantOffice(office: OfficeWithCounts): PlatformTenantOfficeDto {
  return {
    id: legacyIdToUuid(office.id),
    tenantId: legacyIdToUuid(office.tenantId),
    name: office.name,
    slug: slugify(office.name),
    status: (office.status ?? "").toLowerCase() === "archived" ? "archived" : "active",
    createdAt: toIsoTimestamp(office.createdAt),
    location: office.location ?? "",
    staffCount: office.staffCount,
  };
}
