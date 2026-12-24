import { OWNER_ONLY_PERMISSION_KEYS } from "@/lib/built-in-roles";
import { isApiError, type PermissionCatalog } from "@/api";
import type { PermissionCatalogItemDto } from "@/contracts";
import { isSensitivePermissionKey } from "@/lib/permission-sensitivity";
import { roleColorFromKey } from "@/lib/role-colors";
import { roleKeyError } from "@/lib/role-key-error";

export { isSensitivePermissionKey, roleColorFromKey };

export interface OfficeAdminCatalogCategory {
  readonly catName: string;
  readonly perms: readonly PermissionCatalogItemDto[];
  readonly visible: readonly PermissionCatalogItemDto[];
}

export function mapOfficeAdminRoleError(
  error: unknown,
  fallback: string
): {
  formError: string | null;
  fieldErrors: { name?: string; key?: string; permissions?: string };
} {
  if (!isApiError(error)) {
    return { formError: error instanceof Error ? error.message : fallback, fieldErrors: {} };
  }
  const fieldErrors: { name?: string; key?: string; permissions?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !fieldErrors.name) fieldErrors.name = detail.message;
    else if (detail.field === "key" && !fieldErrors.key) fieldErrors.key = detail.message;
    else if (
      (detail.field === "permissions" || detail.field?.startsWith("permissions.")) &&
      !fieldErrors.permissions
    ) {
      fieldErrors.permissions = detail.message;
    }
  }
  fieldErrors.key ??= roleKeyError(error.code);
  const hasFieldError = Boolean(fieldErrors.name || fieldErrors.key || fieldErrors.permissions);
  return { formError: hasFieldError ? null : error.message, fieldErrors };
}

export function slugifyAdminRoleKey(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export function extractAdminOfficeCatalogCategories(
  catalog: PermissionCatalog | undefined
): ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]> {
  const byName = new Map<string, PermissionCatalogItemDto[]>();
  for (const scope of catalog?.scopes ?? []) {
    if (scope.id !== "office" && scope.id !== "shared") continue;
    for (const cat of scope.categories) {
      const grantable = cat.permissions.filter((p) => !OWNER_ONLY_PERMISSION_KEYS.has(p.key));
      if (grantable.length === 0) continue;
      byName.set(cat.name, [...(byName.get(cat.name) ?? []), ...grantable]);
    }
  }
  return [...byName];
}

export function filterAdminOfficeCatalogCategories(
  categories: ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]>,
  searchQuery: string
): OfficeAdminCatalogCategory[] {
  const queryLower = searchQuery.trim().toLowerCase();
  const result: OfficeAdminCatalogCategory[] = [];
  for (const [catName, perms] of categories) {
    const visible = queryLower
      ? perms.filter((p) => `${p.key} ${p.description}`.toLowerCase().includes(queryLower))
      : perms;
    if (visible.length > 0) result.push({ catName, perms, visible });
  }
  return result;
}

export function toggleAdminPermissionKeys(
  current: readonly string[],
  perms: readonly PermissionCatalogItemDto[],
  grant: boolean
): string[] {
  const next = new Set(current);
  for (const perm of perms) {
    if (grant) next.add(perm.key);
    else next.delete(perm.key);
  }
  return [...next];
}
