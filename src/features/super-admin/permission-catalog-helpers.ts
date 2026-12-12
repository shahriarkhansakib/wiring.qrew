import type { TabItem } from "@/components/ui";
import type { PermissionCatalogCategory, PermissionCatalogScope } from "@/api";
import type { PermissionCatalogItemDto } from "@/contracts";

export interface FilteredCatalogCategory {
  name: string;
  slug: string;
  allPerms: PermissionCatalogItemDto[];
  visiblePerms: PermissionCatalogItemDto[];
}

export function getScopePermissions(
  scope: PermissionCatalogScope | undefined
): PermissionCatalogItemDto[] {
  if (!scope) return [];
  return scope.categories.flatMap((category) => category.permissions);
}

export function matchesCatalogPermission(
  perm: PermissionCatalogItemDto,
  queryLower: string
): boolean {
  if (!queryLower) return true;
  return `${perm.key} ${perm.description} ${perm.moduleKey}`.toLowerCase().includes(queryLower);
}

export function filterScopeCategories(
  categories: readonly PermissionCatalogCategory[],
  searchQuery: string
): FilteredCatalogCategory[] {
  const queryLower = searchQuery.toLowerCase().trim();
  return categories
    .map((category) => ({
      name: category.name,
      slug: category.slug,
      allPerms: category.permissions,
      visiblePerms: category.permissions.filter((perm) =>
        matchesCatalogPermission(perm, queryLower)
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

export function buildScopeTabItems(
  scopes: readonly PermissionCatalogScope[],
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
