import { API_MODE, isApiError } from "@/api";
import type { AccountTenantItemDto, AuditLogDto } from "@/contracts";
import type { TenantSlug } from "@/lib/slugs";

export interface ExtractedAccountApiErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
}

/** Brands a validated API tenant slug string for route builders. */
export function asTenantSlug(slug: string): TenantSlug {
  return slug as TenantSlug;
}

/** Filters Account Hub organizations by name, slug, or lifecycle status. */
export function filterAccountTenants(
  tenants: readonly AccountTenantItemDto[],
  query: string,
): AccountTenantItemDto[] {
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
export function computeAccountSummary(tenants: readonly AccountTenantItemDto[]): {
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
