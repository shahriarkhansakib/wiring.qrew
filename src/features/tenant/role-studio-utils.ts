import {
  buildPermissionLookupMaps,
  resolveCanonicalPermissionKey,
  type PermissionCatalogDto,
  type PermissionCatalogItemDto,
  type TenantRoleScope,
  type TenantStudioRoleDto,
} from "@/contracts";
import { ROLE_COLOR_PALETTE } from "@/lib/role-colors";

export type RoleScope = TenantRoleScope;
export type EditorTab = "display" | "permissions";

export interface RoleDraft {
  readonly name: string;
  readonly key: string;
  readonly color: string;
  readonly scopeType: RoleScope;
  readonly officeId: string;
  readonly permissions: readonly string[];
}

export const ROLE_COLORS = ROLE_COLOR_PALETTE;

export const EMPTY_ROLE_DRAFT: RoleDraft = {
  name: "",
  key: "",
  color: ROLE_COLORS[0],
  scopeType: "tenant",
  officeId: "",
  permissions: [],
};

export function roleColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return ROLE_COLORS[hash % ROLE_COLORS.length] ?? ROLE_COLORS[0];
}

export function resolveRoleColor(role: Pick<TenantStudioRoleDto, "key" | "color">): string {
  return role.color ?? roleColor(role.key);
}

export function slugifyRoleKey(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export function isEligiblePermission(
  perm: PermissionCatalogItemDto,
  scopeType: RoleScope
): boolean {
  if (perm.key === "tenant:owner:transfer" || perm.legacyKeys.includes("tenant.owner.transfer")) {
    return false;
  }
  if (scopeType === "office") {
    return perm.scopeLevel === "office";
  }
  return perm.scopeLevel !== "platform";
}

export function flattenCatalogPermissions(
  catalog: PermissionCatalogDto | undefined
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

export function canonicalizeRolePermissions(
  permissions: readonly string[],
  catalogItems: readonly PermissionCatalogItemDto[]
): string[] {
  if (catalogItems.length === 0) return [...new Set(permissions)];
  const { legacyToCanonical } = buildPermissionLookupMaps(catalogItems);
  const resolved = new Set<string>();
  for (const key of permissions) {
    resolved.add(resolveCanonicalPermissionKey(key, legacyToCanonical));
  }
  return [...resolved];
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

export function draftFromRole(
  role: TenantStudioRoleDto,
  catalogItems: readonly PermissionCatalogItemDto[] = []
): RoleDraft {
  return {
    name: role.name,
    key: role.key,
    color: resolveRoleColor(role),
    scopeType: role.scopeType === "office" ? "office" : "tenant",
    officeId: role.officeId ?? "",
    permissions: canonicalizeRolePermissions(role.permissions, catalogItems),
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
      !perm.title.toLowerCase().includes(q) &&
      !perm.category.toLowerCase().includes(q) &&
      !perm.description.toLowerCase().includes(q)
    ) {
      continue;
    }
    const list = groups.get(perm.category) ?? [];
    list.push(perm);
    groups.set(perm.category, list);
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
