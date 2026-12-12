import { isApiError } from "@/api";
import type { TenantAssignableRoleDto } from "@/contracts";

/** Capitalizes a contract lifecycle status enum value for display in `StatusBadge`. */
export function formatLifecycleLabel(status: string): string {
  if (!status) return "Active";
  return status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();
}

/** Formats an ISO timestamp string to its YYYY-MM-DD calendar date portion. */
export function formatIsoDate(value: string): string {
  if (!value) return "";
  return value.length >= 10 ? value.slice(0, 10) : value;
}

/** Maps `ApiError` validation details to field messages and a form-level fallback error. */
export function extractFieldErrors(
  error: unknown,
  allowedFields: readonly string[],
  fallbackMessage: string
): { fieldErrors: Record<string, string>; formError: string | null } {
  if (!isApiError(error)) {
    return {
      fieldErrors: {},
      formError: error instanceof Error ? error.message : fallbackMessage,
    };
  }

  const fieldErrors: Record<string, string> = {};
  const allowed = new Set(allowedFields);
  for (const detail of error.details) {
    if (detail.field && allowed.has(detail.field) && !fieldErrors[detail.field]) {
      fieldErrors[detail.field] = detail.message;
    }
  }

  return {
    fieldErrors,
    formError: Object.keys(fieldErrors).length === 0 ? error.message : null,
  };
}

/** Builds Select options for assignable tenant roles, enforcing Platform Owner restriction. */
export function buildRoleSelectOptions(
  assignableRoles: readonly TenantAssignableRoleDto[],
  isPlatformOwner: boolean
) {
  return assignableRoles.map((r) => {
    const restricted = isPlatformOwner && r.name === "Tenant Admin";
    return {
      value: r.name,
      disabled: restricted,
      label: `${r.name}${r.isCustom ? ` (Custom · ${r.scopeType})` : ""}${
        restricted ? " (Restricted for Platform Owner)" : ""
      }`,
    };
  });
}
