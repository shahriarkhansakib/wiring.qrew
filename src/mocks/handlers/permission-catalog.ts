import { HttpResponse, http } from "msw";
import {
  PERMISSION_CATALOG_VERSION,
  PermissionCatalogQuerySchema,
  type PermissionCatalogDto,
  type PermissionCatalogItemDto,
} from "@/contracts";
import { validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { searchParams } from "../office-state";
import {
  CANONICAL_PERMISSION_CATALOG,
  PERMISSION_CATALOG_UPDATED_AT,
} from "../permission-catalog-data";

const CATALOG_PATH = "*/api/v1/permission-catalog";

function matchesSearch(item: PermissionCatalogItemDto, queryLower: string): boolean {
  const haystack = [
    item.key,
    item.title,
    item.description,
    item.resource,
    item.action,
    item.scope,
    item.planFeature ?? "",
    ...item.legacyKeys,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(queryLower);
}

/**
 * Shared Permission Catalog (read-only).
 * Used by Super Admin (`/super-admin/permission-catalog`) plus Tenant (#74) and Office (#77) role studios.
 * Permissions: `platform:permissions:read` for Super Admin; role-studio read access in tenant/office (enforced in #3).
 */
export const permissionCatalogHandlers = [
  http.get(CATALOG_PATH, ({ request }) => {
    const parsedQuery = PermissionCatalogQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) {
      return validationErrorResponse(parsedQuery.error, "Invalid permission catalog query");
    }

    if (currentMockControls().empty) {
      const emptyBody: PermissionCatalogDto = {
        catalogVersion: PERMISSION_CATALOG_VERSION,
        updatedAt: PERMISSION_CATALOG_UPDATED_AT,
        scopes: [],
      };
      return HttpResponse.json(emptyBody);
    }

    const { scope, type, search } = parsedQuery.data;
    const queryLower = search ? search.toLowerCase() : "";

    const scopes = CANONICAL_PERMISSION_CATALOG.scopes
      .filter((s) => !scope || s.id === scope)
      .map((s) => ({
        ...s,
        categories: s.categories
          .map((cat) => ({
            ...cat,
            permissions: cat.permissions.filter((perm) => {
              if (type && perm.type !== type) return false;
              if (queryLower && !matchesSearch(perm, queryLower)) return false;
              return true;
            }),
          }))
          .filter((cat) => cat.permissions.length > 0),
      }));

    const body: PermissionCatalogDto = {
      catalogVersion: CANONICAL_PERMISSION_CATALOG.catalogVersion,
      updatedAt: CANONICAL_PERMISSION_CATALOG.updatedAt,
      scopes,
    };
    return HttpResponse.json(body);
  }),
];
