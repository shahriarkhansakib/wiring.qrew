import type { PermissionCatalogItemDto, PermissionScopeType } from "@/contracts";

/**
 * `GET /api/v1/permissions` is a flat list. The catalog screen and the role studios browse it by
 * scope and module, so it is grouped here, once.
 */
export interface PermissionCatalogCategory {
  name: string;
  slug: string;
  permissions: PermissionCatalogItemDto[];
}

export interface PermissionCatalogScope {
  id: PermissionScopeType;
  name: string;
  description: string;
  categories: PermissionCatalogCategory[];
}

export interface PermissionCatalog {
  scopes: PermissionCatalogScope[];
}

const SCOPES: ReadonlyArray<Omit<PermissionCatalogScope, "categories">> = [
  { id: "platform", name: "Platform Permissions", description: "Qrew's own platform workspaces" },
  { id: "tenant", name: "Tenant Permissions", description: "Across one organization and its offices" },
  { id: "office", name: "Office Permissions", description: "Inside one office" },
  { id: "shared", name: "Shared Permissions", description: "Granted at tenant or office scope" },
];

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function buildPermissionCatalog(items: readonly PermissionCatalogItemDto[]): PermissionCatalog {
  const scopes = SCOPES.map((scope) => {
    const categories = new Map<string, PermissionCatalogItemDto[]>();
    for (const item of items) {
      if (item.scopeType !== scope.id) continue;
      categories.set(item.moduleKey, [...(categories.get(item.moduleKey) ?? []), item]);
    }
    return {
      ...scope,
      categories: [...categories].map(([name, permissions]) => ({ name, slug: slugify(name), permissions })),
    };
  });
  return { scopes: scopes.filter((scope) => scope.categories.length > 0) };
}
