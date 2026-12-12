import {
  OfficeLifecycleStatusSchema,
  TenantLifecycleStatusSchema,
  type AccountTenantItemDto,
  type AuditLogDto,
  type OfficeLifecycleStatus,
  type PlatformTenantListItemDto,
  type PlatformTenantOfficeDto,
  type SubscriptionPlanDto,
  type TenantLifecycleStatus,
  type TenantMemberDto,
  type TenantMemberStatus,
  type TenantPortalSummaryDto,
} from "@/contracts";
import { PLAN_QUOTA_MAX, PLAN_TEXT_LIMITS } from "@/contracts";
import { normalizePlanCurrency } from "@/lib/data-store";
import { majorNumberToMinor } from "@/lib/money";
import type {
  AuditLogEntry,
  OfficeWithCounts,
  SubscriptionPlan,
  TenantMember,
  TenantMemberWithUser,
  TenantWithCounts,
  User,
} from "@/lib/types";

/**
 * DataStore records → contract DTOs. The rules here are what the real backend computes, so
 * they are spelled out:
 * - `lifecycleStatus` is the store's tenant status lower-cased; an unknown value reads as `active`.
 * - `status` (qrew1) is `suspended` only when the lifecycle is `suspended`, else `active`.
 * - office `lifecycleStatus` is the store's office status lower-cased (`active`, `suspended`,
 *   `archived`); an unknown value reads as `active`. qrew1 `status` is `archived` only when the
 *   lifecycle is `archived`, else `active`.
 * - dates become ISO 8601 (a date-only `2026-09-12` becomes midnight UTC). The store always sets
 *   one; a missing or unparsable date becomes the Unix epoch (prototype-only fallback — the real
 *   backend stores `createdAt` as NOT NULL).
 * - slugs are the stored ones (rules in src/contracts/AGENTS.md, "Slugs and ids").
 */

const EPOCH_ISO = new Date(0).toISOString();

export function toIsoTimestamp(value: string | undefined | null): string {
  if (!value) return EPOCH_ISO;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return `${value.replace(" ", "T")}.000Z`;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? EPOCH_ISO : parsed.toISOString();
}

export function toLifecycleStatus(status: string | undefined | null): TenantLifecycleStatus {
  const parsed = TenantLifecycleStatusSchema.safeParse((status ?? "").toLowerCase());
  return parsed.success ? parsed.data : "active";
}

export function toOfficeLifecycleStatus(status: string | undefined | null): OfficeLifecycleStatus {
  const parsed = OfficeLifecycleStatusSchema.safeParse((status ?? "").toLowerCase());
  return parsed.success ? parsed.data : "active";
}

export function toPlatformTenantListItem(tenant: TenantWithCounts): PlatformTenantListItemDto {
  const lifecycleStatus = toLifecycleStatus(tenant.status);
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    status: lifecycleStatus === "suspended" ? "suspended" : "active",
    memberCount: tenant.memberCount,
    officeCount: tenant.officeCount,
    createdAt: toIsoTimestamp(tenant.createdAt),
    ownerName: tenant.ownerName ?? "",
    ownerEmail: tenant.ownerEmail ?? "",
    planKey: tenant.plan ?? "",
    lifecycleStatus,
  };
}

export function toPlatformTenantOffice(office: OfficeWithCounts): PlatformTenantOfficeDto {
  const lifecycleStatus = toOfficeLifecycleStatus(office.status);
  return {
    id: office.id,
    tenantId: office.tenantId,
    name: office.name,
    slug: office.slug,
    status: lifecycleStatus === "archived" ? "archived" : "active",
    createdAt: toIsoTimestamp(office.createdAt),
    location: office.location ?? "",
    staffCount: office.staffCount,
    lifecycleStatus,
  };
}

/** A tenant is on a plan when its plan key equals the plan's key, ignoring case. */
export function isTenantOnPlan(tenant: { plan?: string | null }, planKey: string): boolean {
  return (tenant.plan ?? "").toLowerCase() === planKey.toLowerCase();
}

/**
 * Subscription plan → DTO.
 * - `currency` is the store's code; a missing (saved before #16) or unknown code reads as USD.
 * - quotas are clamped to 1–1,000,000; entitlements with an empty name are dropped and names are
 *   cut to 80 characters (old-store data the API would reject on write).
 * - prices: the store keeps major units for the unmigrated screens; they become integer minor
 *   units of the plan's currency through a decimal string (no float arithmetic).
 * - `accentColor` is `#RRGGBB` upper case, or null when the plan uses the theme default.
 * - `auditRetention` / `supportSla` are empty strings when the plan has none.
 * - `tenantCount` counts the tenants whose plan key matches (see `isTenantOnPlan`).
 */
export function toSubscriptionPlanDto(
  plan: SubscriptionPlan,
  tenants: ReadonlyArray<{ plan?: string | null }>
): SubscriptionPlanDto {
  const currency = normalizePlanCurrency(plan.currency);
  const clampQuota = (value: number) =>
    Math.min(PLAN_QUOTA_MAX, Math.max(1, Number.isInteger(value) ? value : Math.trunc(value) || 1));
  const accent = (plan.accentColor ?? "").trim();
  return {
    id: plan.id,
    key: plan.key,
    name: plan.name,
    tagline: plan.tagline ?? "",
    badge: plan.badge ?? "",
    accentColor: /^#[0-9a-f]{6}$/i.test(accent) ? accent.toUpperCase() : null,
    currency,
    monthlyPriceMinor: majorNumberToMinor(plan.monthlyPrice, currency),
    annualPriceMinor: majorNumberToMinor(plan.annualPrice, currency),
    isPopular: Boolean(plan.isPopular),
    isCustom: Boolean(plan.isCustom),
    auditRetention: plan.auditRetention ?? "",
    supportSla: plan.supportSla ?? "",
    quotas: {
      offices: clampQuota(plan.quotas.offices),
      staff: clampQuota(plan.quotas.staff),
      clients: clampQuota(plan.quotas.clients),
      storageGB: clampQuota(plan.quotas.storageGB),
      invoicesPerMonth: clampQuota(plan.quotas.invoicesPerMonth),
    },
    entitlements: plan.entitlements
      .map((entitlement) => ({
        name: String(entitlement.name ?? "").trim().slice(0, PLAN_TEXT_LIMITS.entitlementName),
        included: Boolean(entitlement.included),
      }))
      .filter((entitlement) => entitlement.name.length > 0),
    tenantCount: tenants.filter((tenant) => isTenantOnPlan(tenant, plan.key)).length,
  };
}

export function toTenantPortalSummary(tenant: TenantWithCounts): TenantPortalSummaryDto {
  const lifecycleStatus = toLifecycleStatus(tenant.status);
  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    status: lifecycleStatus === "suspended" ? "suspended" : "active",
  };
}

export function toAccountTenantItem(
  tenant: TenantWithCounts,
  holder: User | null,
  memberships: ReadonlyArray<TenantMember>,
): AccountTenantItemDto {
  const lifecycleStatus = toLifecycleStatus(tenant.status);
  const isOwner =
    (holder !== null && tenant.qrewAccountUserId === holder.id) ||
    (holder !== null && tenant.ownerEmail.toLowerCase() === holder.email.toLowerCase());
  const membership = holder
    ? memberships.find((m) => m.tenantId === tenant.id && m.userId === holder.id)
    : undefined;

  const rawMembershipStatus = (membership?.status ?? "Active").toLowerCase();
  const membershipStatus =
    rawMembershipStatus === "suspended"
      ? "suspended"
      : rawMembershipStatus === "revoked"
        ? "revoked"
        : "active";

  const roleMap: Record<string, string> = {
    "tenant admin": "tenant_admin",
    "tenant manager": "tenant_manager",
    "tenant member": "tenant_member",
  };
  const roleKey = isOwner
    ? "tenant_owner"
    : membership
      ? roleMap[membership.tenantRole.toLowerCase()] ??
        membership.tenantRole.toLowerCase().replace(/\s+/g, "_")
      : "tenant_owner";

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    status: lifecycleStatus === "suspended" ? "suspended" : "active",
    createdAt: toIsoTimestamp(tenant.createdAt),
    roleKey,
    membershipStatus,
    plan: tenant.plan ?? "Enterprise",
    officeCount: tenant.officeCount,
    memberCount: tenant.memberCount,
  };
}

export function toAuditLogDto(
  entry: AuditLogEntry,
  context: {
    tenantId: string | null;
    officeIds: ReadonlySet<string>;
    users: ReadonlyArray<User>;
  },
): AuditLogDto {
  const actorName = entry.actor?.trim() || null;
  const actorUser = actorName
    ? context.users.find((u) => u.name.toLowerCase() === actorName.toLowerCase())
    : undefined;
  const isOfficeTarget =
    context.officeIds.has(entry.resourceId) || entry.resourceType.toLowerCase().includes("office");

  return {
    id: entry.id,
    actorUserId: actorUser?.id ?? null,
    actorEmail: actorUser?.email ?? null,
    actorName,
    tenantId: context.tenantId,
    officeId: context.officeIds.has(entry.resourceId) ? entry.resourceId : null,
    scopeType: isOfficeTarget
      ? "office"
      : entry.action === "SIGN_UP" || entry.action === "SIGN_IN"
        ? "authn"
        : "tenant",
    action: entry.action,
    targetType: entry.resourceType,
    targetId: entry.resourceId,
    metadata: { description: entry.description },
    createdAt: toIsoTimestamp(entry.timestamp),
  };
}

export function toTenantMemberDto(
  member: TenantMemberWithUser,
  users: ReadonlyArray<User>
): TenantMemberDto {
  const rawStatus = (member.status ?? "Active").toLowerCase();
  const status: TenantMemberStatus =
    rawStatus === "suspended" ? "suspended" : rawStatus === "revoked" ? "revoked" : "active";
  const fullUser = users.find((u) => u.id === member.userId);
  return {
    id: member.id,
    tenantId: member.tenantId,
    userId: member.userId,
    tenantRole: member.tenantRole,
    status,
    joinedAt: toIsoTimestamp(member.joinedAt),
    user: {
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      platformRole: fullUser?.platformRole ?? "Platform User",
    },
  };
}
