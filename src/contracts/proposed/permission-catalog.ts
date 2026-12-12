// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Canonical Permission Catalog contract (Issues #89 & #3).
// Reconciles legacy `permission-catalog-data.ts` (`resource:action`) keys with `OFFICE_PERMISSION_KEYS`
// (`proposed/office-common.ts`) and platform/member contracts under a single `<scope>:<resource>:<action>`
// grammar. Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { IsoDateTimeSchema } from "./office-common";

export const PERMISSION_CATALOG_VERSION = "1.0.0";

export const PERMISSION_CATALOG_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
} as const;

export const PERMISSION_SCOPE_ORDER = ["platform", "tenant", "office"] as const;

export const PermissionScopeIdSchema = z.enum(PERMISSION_SCOPE_ORDER);
export type PermissionScopeId = z.infer<typeof PermissionScopeIdSchema>;

export const PermissionAccessTypeSchema = z.enum(["read", "write", "danger"]);
export type PermissionAccessType = z.infer<typeof PermissionAccessTypeSchema>;

/**
 * Canonical colon-separated permission key (`<scope>:<resource>:<action>`, allowing nested resource
 * segments such as `office:files:stage:advance` or `office:ecommerce:products:read`).
 * Keys are immutable once assigned to a role.
 */
export const PermissionKeySchema = z
  .string()
  .trim()
  .min(3)
  .max(120)
  .regex(
    /^(?:platform|tenant|office|member):[a-z][a-z0-9_-]*(?::[a-z0-9_-]+)+$/,
    "Expected canonical <scope>:<resource>:<action> permission key"
  );

export type PermissionKey = z.infer<typeof PermissionKeySchema>;

export const PermissionCatalogQuerySchema = z
  .object({
    scope: PermissionScopeIdSchema.optional(),
    type: PermissionAccessTypeSchema.optional(),
    search: z.string().trim().max(120).optional(),
  })
  .strict();

export type PermissionCatalogQuery = z.infer<typeof PermissionCatalogQuerySchema>;

export const PermissionCatalogItemDtoSchema = z.object({
  key: PermissionKeySchema,
  resource: z.string().trim().min(1).max(80),
  action: z.string().trim().min(1).max(80),
  scopeLevel: PermissionScopeIdSchema,
  category: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(120),
  scope: z.string().trim().min(1).max(80),
  type: PermissionAccessTypeSchema,
  description: z.string().trim().min(1).max(400),
  sensitive: z.boolean(),
  planFeature: z.string().trim().min(1).max(80).nullable(),
  legacyKeys: z.array(z.string().trim().min(1)),
});

export type PermissionCatalogItemDto = z.infer<typeof PermissionCatalogItemDtoSchema>;

export const PermissionCatalogCategoryDtoSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(120),
  permissions: z.array(PermissionCatalogItemDtoSchema),
});

export type PermissionCatalogCategoryDto = z.infer<typeof PermissionCatalogCategoryDtoSchema>;

export const PermissionCatalogScopeDtoSchema = z.object({
  id: PermissionScopeIdSchema,
  name: z.string().trim().min(1).max(120),
  scopeLabel: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(300),
  categories: z.array(PermissionCatalogCategoryDtoSchema),
});

export type PermissionCatalogScopeDto = z.infer<typeof PermissionCatalogScopeDtoSchema>;

export const PermissionCatalogDtoSchema = z.object({
  catalogVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  updatedAt: IsoDateTimeSchema,
  scopes: z.array(PermissionCatalogScopeDtoSchema),
});

export type PermissionCatalogDto = z.infer<typeof PermissionCatalogDtoSchema>;

export interface PermissionLookupMaps {
  byKey: Map<string, PermissionCatalogItemDto>;
  legacyToCanonical: Map<string, string>;
}

/** Builds canonical and legacy-alias lookup maps from catalog items. */
export function buildPermissionLookupMaps(
  items: readonly PermissionCatalogItemDto[]
): PermissionLookupMaps {
  const byKey = new Map<string, PermissionCatalogItemDto>();
  const legacyToCanonical = new Map<string, string>();
  for (const item of items) {
    byKey.set(item.key, item);
    for (const legacyKey of item.legacyKeys) {
      if (!legacyToCanonical.has(legacyKey)) {
        legacyToCanonical.set(legacyKey, item.key);
      }
    }
  }
  return { byKey, legacyToCanonical };
}

/** Resolves a legacy or canonical permission key to its canonical key when mapped. */
export function resolveCanonicalPermissionKey(
  key: string,
  legacyToCanonical: ReadonlyMap<string, string>
): string {
  return legacyToCanonical.get(key) ?? key;
}

/** Checks whether a catalog permission is granted by a role holding canonical or legacy keys. */
export function isCatalogPermissionGranted(
  perm: PermissionCatalogItemDto,
  grantedKeys: ReadonlySet<string>
): boolean {
  if (grantedKeys.has(perm.key)) return true;
  return perm.legacyKeys.some((legacyKey) => grantedKeys.has(legacyKey));
}

/**
 * Updates a role's permission list for `targetPerms`, normalizing touched legacy keys to canonical
 * keys while preserving any unrelated keys already assigned to the role.
 */
export function applyCatalogPermissionToggle(
  currentPermissions: readonly string[],
  targetPerms: readonly PermissionCatalogItemDto[],
  grant: boolean
): string[] {
  const next = new Set(currentPermissions);
  for (const perm of targetPerms) {
    for (const legacyKey of perm.legacyKeys) {
      next.delete(legacyKey);
    }
    if (grant) next.add(perm.key);
    else next.delete(perm.key);
  }
  return Array.from(next);
}
