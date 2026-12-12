import { isApiError } from "@/api";
import type { PermissionCatalog } from "@/api";
import type { PermissionCatalogItemDto } from "@/contracts";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";

export const OFFICE_ROLE_COLORS = [
  { label: "Blurple", hex: ROLE_COLOR_PALETTE[0] },
  { label: "Ocean Blue", hex: ROLE_COLOR_PALETTE[1] },
  { label: "Maritime Teal", hex: ROLE_COLOR_PALETTE[8] },
  { label: "Emerald", hex: ROLE_COLOR_PALETTE[5] },
  { label: "Amber", hex: ROLE_COLOR_PALETTE[6] },
  { label: "Crimson", hex: ROLE_COLOR_PALETTE[4] },
  { label: "Executive Slate", hex: ROLE_COLOR_PALETTE[7] },
] as const;

export interface OfficeCatalogCategory {
  readonly catName: string;
  readonly perms: readonly PermissionCatalogItemDto[];
  readonly visible: readonly PermissionCatalogItemDto[];
}

/** Modules an office role may hold: office keys, then Qrew's shared keys. */
export function extractOfficeCatalogCategories(
  catalog: PermissionCatalog | undefined
): ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]> {
  const byName = new Map<string, PermissionCatalogItemDto[]>();
  for (const scope of catalog?.scopes ?? []) {
    if (scope.id !== "office" && scope.id !== "shared") continue;
    for (const cat of scope.categories) {
      byName.set(cat.name, [...(byName.get(cat.name) ?? []), ...cat.permissions]);
    }
  }
  return [...byName];
}

export function filterOfficeCatalogCategories(
  categories: ReadonlyArray<readonly [string, readonly PermissionCatalogItemDto[]]>,
  searchQuery: string
): OfficeCatalogCategory[] {
  const queryLower = searchQuery.trim().toLowerCase();
  const result: OfficeCatalogCategory[] = [];
  for (const [catName, perms] of categories) {
    const visible = queryLower
      ? perms.filter((p) => `${p.key} ${p.description}`.toLowerCase().includes(queryLower))
      : perms;
    if (visible.length > 0) result.push({ catName, perms, visible });
  }
  return result;
}

export function countGrantedPermissions(
  perms: readonly PermissionCatalogItemDto[],
  grantedSet: ReadonlySet<string>
): number {
  return perms.filter((p) => grantedSet.has(p.key)).length;
}

export function togglePermissionKeys(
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

export function mapOfficeRoleApiError(error: unknown, fallback: string): {
  formError: string | null;
  fieldErrors: { name?: string; description?: string; color?: string };
} {
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error ? error.message : fallback,
      fieldErrors: {},
    };
  }
  const fieldErrors: { name?: string; description?: string; color?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !fieldErrors.name) fieldErrors.name = detail.message;
    else if (detail.field === "description" && !fieldErrors.description) {
      fieldErrors.description = detail.message;
    } else if (detail.field === "color" && !fieldErrors.color) {
      fieldErrors.color = detail.message;
    }
  }
  const hasFieldError = Boolean(fieldErrors.name || fieldErrors.description || fieldErrors.color);
  return {
    formError: hasFieldError ? null : error.message,
    fieldErrors,
  };
}
