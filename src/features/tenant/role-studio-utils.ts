import { OWNER_ONLY_PERMISSION_KEYS } from "@/lib/built-in-roles";
import { isApiError, type PermissionCatalog } from "@/api";
import type { PermissionCatalogItemDto, RoleDto } from "@/contracts";
import { isSensitivePermissionKey } from "@/lib/permission-sensitivity";
import { ROLE_COLOR_PALETTE, roleColorFromKey } from "@/lib/role-colors";

export type RoleScope = "tenant" | "office";
export type EditorTab = "display" | "permissions" | "members";

export interface RoleDraft {
  readonly name: string;
  readonly key: string;
  readonly scopeType: RoleScope;
  readonly officeId: string;
  readonly permissions: readonly string[];
}

export const ROLE_COLORS = ROLE_COLOR_PALETTE;

export const EMPTY_ROLE_DRAFT: RoleDraft = {
  name: "",
  key: "",
  scopeType: "tenant",
  officeId: "",
  permissions: [],
};

export function roleColor(key: string): string {
  return roleColorFromKey(key);
}

export function resolveRoleColor(role: Pick<RoleDto, "key">): string {
  return roleColorFromKey(role.key);
}

export { isSensitivePermissionKey };

export function slugifyRoleKey(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

/** Qrew's rule for which keys a custom role of this scope may hold. */
/** A role's own side plus shared keys; owner-only actions are never granted through a role. */
export function isEligiblePermission(
  perm: PermissionCatalogItemDto,
  scopeType: RoleScope
): boolean {
  if (OWNER_ONLY_PERMISSION_KEYS.has(perm.key)) return false;
  return perm.scopeType === scopeType || perm.scopeType === "shared";
}

export function flattenCatalogPermissions(
  catalog: PermissionCatalog | undefined
): PermissionCatalogItemDto[] {
  if (!catalog) return [];
  const items: PermissionCatalogItemDto[] = [];
  for (const scope of catalog.scopes) {
    for (const category of scope.categories) {
      for (const perm of category.permissions) {
        items.push(perm);
      }
    }
  }
  return items;
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

export function draftFromRole(role: RoleDto): RoleDraft {
  return {
    name: role.name,
    key: role.key,
    scopeType: role.scopeType === "office" ? "office" : "tenant",
    officeId: role.officeId ?? "",
    permissions: [...role.permissions],
  };
}

export interface PermissionCategoryGroup {
  readonly category: string;
  readonly all: readonly PermissionCatalogItemDto[];
  readonly items: readonly PermissionCatalogItemDto[];
}

export function groupPermissionsByCategory(
  catalogItems: readonly PermissionCatalogItemDto[],
  editorScope: RoleScope,
  permFilter: string,
  showSelectedOnly: boolean,
  selectedSet: ReadonlySet<string>
): PermissionCategoryGroup[] {
  const q = permFilter.trim().toLowerCase();
  const groups = new Map<string, PermissionCatalogItemDto[]>();
  for (const perm of catalogItems) {
    if (!isEligiblePermission(perm, editorScope)) continue;
    if (
      q &&
      !perm.key.toLowerCase().includes(q) &&
      !perm.moduleKey.toLowerCase().includes(q) &&
      !perm.description.toLowerCase().includes(q)
    ) {
      continue;
    }
    const list = groups.get(perm.moduleKey) ?? [];
    list.push(perm);
    groups.set(perm.moduleKey, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, all]) => {
      all.sort((a, b) => a.key.localeCompare(b.key));
      return {
        category,
        all,
        items: showSelectedOnly ? all.filter((p) => selectedSet.has(p.key)) : all,
      };
    })
    .filter((group) => group.items.length > 0);
}

export function triggerCatalogJsonDownload(catalogItems: readonly PermissionCatalogItemDto[]): void {
  const blob = new Blob([JSON.stringify(catalogItems, null, 2) + "\n"], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "permission-catalog.json";
  a.click();
  URL.revokeObjectURL(url);
}

export interface TenantRoleFieldErrors {
  readonly name?: string;
  readonly key?: string;
  readonly officeId?: string;
  readonly permissions?: string;
}

export function mapTenantRoleMutationError(
  error: unknown,
  fallback: string
): {
  formError: string | null;
  fieldErrors: TenantRoleFieldErrors;
} {
  if (!isApiError(error)) {
    return {
      formError: error instanceof Error ? error.message : fallback,
      fieldErrors: {},
    };
  }
  const fieldErrors: { name?: string; key?: string; officeId?: string; permissions?: string } = {};
  for (const detail of error.details) {
    if (detail.field === "name" && !fieldErrors.name) fieldErrors.name = detail.message;
    else if (detail.field === "key" && !fieldErrors.key) fieldErrors.key = detail.message;
    else if (detail.field === "officeId" && !fieldErrors.officeId) {
      fieldErrors.officeId = detail.message;
    } else if (
      (detail.field === "permissions" || detail.field?.startsWith("permissions.")) &&
      !fieldErrors.permissions
    ) {
      fieldErrors.permissions = detail.message;
    }
  }
  const hasFieldError = Boolean(
    fieldErrors.name || fieldErrors.key || fieldErrors.officeId || fieldErrors.permissions
  );
  return {
    formError: hasFieldError ? null : error.message,
    fieldErrors,
  };
}
