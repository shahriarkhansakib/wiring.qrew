import type { TabItem } from "@/components/ui";
import type {
  PermissionAccessType,
  PermissionCatalogCategoryDto,
  PermissionCatalogItemDto,
  PermissionCatalogScopeDto,
} from "@/contracts";

export interface AccessGroupMeta {
  id: PermissionAccessType;
  label: string;
}

export const ACCESS_GROUP_META: readonly AccessGroupMeta[] = [
  { id: "read", label: "View" },
  { id: "write", label: "Modify" },
  { id: "danger", label: "Destructive" },
] as const;

export interface FilteredCatalogCategory {
  name: string;
  slug: string;
  allPerms: PermissionCatalogItemDto[];
  visiblePerms: PermissionCatalogItemDto[];
}

export function getScopePermissions(
  scope: PermissionCatalogScopeDto | undefined
): PermissionCatalogItemDto[] {
  if (!scope) return [];
  return scope.categories.flatMap((category) => category.permissions);
}

export function matchesCatalogPermission(
  perm: PermissionCatalogItemDto,
  queryLower: string,
  activeFilters: ReadonlySet<PermissionAccessType>
): boolean {
  const matchesType = activeFilters.size === 0 || activeFilters.has(perm.type);
  if (!matchesType) return false;
  if (!queryLower) return true;

  const haystack = [
    perm.key,
    perm.title,
    perm.description,
    perm.resource,
    perm.action,
    perm.scope,
    perm.planFeature ?? "",
    ...perm.legacyKeys,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(queryLower);
}

export function filterScopeCategories(
  categories: readonly PermissionCatalogCategoryDto[],
  searchQuery: string,
  activeFilters: ReadonlySet<PermissionAccessType>
): FilteredCatalogCategory[] {
  const queryLower = searchQuery.toLowerCase().trim();
  return categories
    .map((category) => ({
      name: category.name,
      slug: category.slug,
      allPerms: category.permissions,
      visiblePerms: category.permissions.filter((perm) =>
        matchesCatalogPermission(perm, queryLower, activeFilters)
      ),
    }))
    .filter((category) => category.visiblePerms.length > 0);
}

export function countSelectedInPermissions(
  perms: readonly PermissionCatalogItemDto[],
  selectedKeys: ReadonlySet<string>
): number {
  let count = 0;
  for (const perm of perms) {
    if (selectedKeys.has(perm.key)) count += 1;
  }
  return count;
}

export function countDestructiveSelected(
  scopes: readonly PermissionCatalogScopeDto[],
  selectedKeys: ReadonlySet<string>
): number {
  let count = 0;
  for (const scope of scopes) {
    for (const category of scope.categories) {
      for (const perm of category.permissions) {
        if (perm.type === "danger" && selectedKeys.has(perm.key)) {
          count += 1;
        }
      }
    }
  }
  return count;
}

export function buildScopeTabItems(
  scopes: readonly PermissionCatalogScopeDto[],
  selectedKeys: ReadonlySet<string>
): TabItem[] {
  return scopes.map((scope) => {
    const perms = getScopePermissions(scope);
    const selectedCount = countSelectedInPermissions(perms, selectedKeys);
    return {
      id: scope.id,
      label: scope.name.replace(" Permissions", ""),
      badge: selectedCount > 0 ? `${perms.length} · ${selectedCount} selected` : perms.length,
    };
  });
}
