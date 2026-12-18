import { API_MODE, isApiError } from "@/api";
import type { AuditLogDto, OfficeWithRoleDto, TenantWithRoleDto } from "@/contracts";
import { filterActiveAccountOffices } from "@/lib/landing";
import type { TenantSlug } from "@/lib/slugs";

export interface TenantOfficeGroup {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  offices: OfficeWithRoleDto[];
}

export interface ExtractedAccountApiErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
}

/**
 * Groups active offices under their owning tenant, preserving tenants with zero offices.
 * When an office row has a blank `tenantName`, the group's name comes from the loaded `tenants` list.
 */
export function groupOfficesByTenant(
  tenants: readonly TenantWithRoleDto[],
  offices: readonly OfficeWithRoleDto[],
): TenantOfficeGroup[] {
  const groups: TenantOfficeGroup[] = [];
  const byId = new Map<string, TenantOfficeGroup>();
  const bySlug = new Map<string, TenantOfficeGroup>();

  for (const tenant of tenants) {
    const group: TenantOfficeGroup = {
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      offices: [],
    };
    groups.push(group);
    byId.set(tenant.id, group);
    if (tenant.slug) {
      bySlug.set(tenant.slug, group);
    }
  }

  for (const office of filterActiveAccountOffices(offices)) {
    const existing =
      byId.get(office.tenantId) ?? (office.tenantSlug ? bySlug.get(office.tenantSlug) : undefined);
    if (existing) {
      existing.offices.push(office);
      continue;
    }

    const fallback: TenantOfficeGroup = {
      tenantId: office.tenantId,
      tenantName: office.tenantName.trim() || office.tenantSlug || office.tenantId,
      tenantSlug: office.tenantSlug,
      offices: [office],
    };
    groups.push(fallback);
    byId.set(fallback.tenantId, fallback);
    if (fallback.tenantSlug) {
      bySlug.set(fallback.tenantSlug, fallback);
    }
  }

  return groups;
}

/** Brands a validated API tenant slug string for route builders. */
export function asTenantSlug(slug: string): TenantSlug {
  return slug as TenantSlug;
}

/** Filters Account Hub organizations by name, slug, or lifecycle status. */
export function filterAccountTenants(
  tenants: readonly TenantWithRoleDto[],
  query: string,
): TenantWithRoleDto[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...tenants];
  return tenants.filter(
    (tenant) =>
      tenant.name.toLowerCase().includes(normalized) ||
      tenant.slug.toLowerCase().includes(normalized) ||
      tenant.status.toLowerCase().includes(normalized),
  );
}

/** Computes summary KPI metrics for the Account Hub overview cards. */
export function computeAccountSummary(tenants: readonly TenantWithRoleDto[]): {
  totalCount: number;
  activeCount: number;
} {
  return {
    totalCount: tenants.length,
    activeCount: tenants.filter((tenant) => tenant.status === "active").length,
  };
}

/** Maps `ApiError` responses into inline field errors (`422` / `details[]`) and form-level alerts. */
export function extractAccountApiErrors(error: unknown): ExtractedAccountApiErrors {
  if (!error) return { fieldErrors: {}, formError: null };
  if (isApiError(error)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422 ? error.message : null;
    return { fieldErrors, formError };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : "Something went wrong.",
  };
}

/** True when an error is an HTTP 401 session failure requiring `/sign-in`. */
export function isUnauthorizedError(error: unknown): boolean {
  return isApiError(error) && error.status === 401;
}

/** Formats an `AuditLogDto` description for the Monitoring modal (`metadata.description` or fallback). */
export function formatAuditLogDescription(log: AuditLogDto): string {
  const raw = log.metadata?.description;
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw.trim();
  }
  return `${log.action} ${log.targetType} (${log.targetId})`;
}

/** Formats an ISO timestamp as `YYYY-MM-DD`. */
export function formatIsoDateShort(iso: string): string {
  if (!iso) return "—";
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

/** Formats an ISO timestamp as `YYYY-MM-DD HH:MM` (UTC slice for deterministic display). */
export function formatIsoDateTimeShort(iso: string): string {
  if (!iso) return "—";
  if (iso.length >= 16 && iso.includes("T")) {
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  }
  return iso;
}

/**
 * Reads ProfileView's `qrew_2fa_*` flag in mock mode until Profile is migrated to the API.
 * Always returns `false` in `http` mode or during SSR.
 */
export function resolveMockLocal2FA(email?: string | null): boolean {
  if (API_MODE !== "mock" || typeof window === "undefined") return false;
  try {
    if (window.localStorage.getItem("qrew_2fa_qrew-account") === "true") {
      return true;
    }
    return email ? window.localStorage.getItem(`qrew_2fa_${email}`) === "true" : false;
  } catch {
    return false;
  }
}
