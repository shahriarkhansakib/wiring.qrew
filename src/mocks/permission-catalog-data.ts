import {
  PermissionCatalogItemDtoSchema,
  PROPOSED_PERMISSION_KEYS,
  type PermissionCatalogItemDto,
} from "@/contracts";
import { OWNER_ONLY_PERMISSION_KEYS } from "@/lib/built-in-roles";
import qrewPermissions from "./qrew-permissions.json";

/** Qrew's `PERMISSION_CATALOG_VERSION`. */
export const PERMISSION_CATALOG_VERSION = "5.2.0";

type ProposedKey = (typeof PROPOSED_PERMISSION_KEYS)[number];

/** Module and description for any remaining proposed keys (Qrew#23). */
const PROPOSED_DETAILS: Record<string, readonly [moduleKey: string, description: string]> = {};

/**
 * What `GET /api/v1/permissions` serves: Qrew's active catalog entries (copied into
 * `qrew-permissions.json` from Qrew#197 `4448702`; never add keys there by hand) followed by any
 * proposed keys, so mock role studios can assign screens Qrew does not cover yet.
 */
export const MOCK_PERMISSIONS: readonly PermissionCatalogItemDto[] = PermissionCatalogItemDtoSchema.array().parse([
  ...qrewPermissions,
  ...PROPOSED_PERMISSION_KEYS.map((key: ProposedKey, index) => ({
    id: `019a0000-0000-7000-9000-${String(index + 1).padStart(12, "0")}`,
    catalogCode: `PROPOSED_${String(index + 1).padStart(6, "0")}`,
    key,
    scopeType: key.startsWith("platform.") ? "platform" : "office",
    moduleKey: PROPOSED_DETAILS[key]?.[0] ?? "Platform",
    description: PROPOSED_DETAILS[key]?.[1] ?? `${key} (proposed in Qrew#23).`,
    isActive: true,
  })),
]);

const KNOWN_KEYS: ReadonlySet<string> = new Set(MOCK_PERMISSIONS.map((item) => item.key));
const CATALOG_BY_KEY: ReadonlyMap<string, PermissionCatalogItemDto> = new Map(
  MOCK_PERMISSIONS.map((item) => [item.key, item] as const)
);

/** Drops keys that are neither in Qrew's catalog nor proposed, such as ones saved before #134. */
export function knownPermissions(permissions: readonly string[]): string[] {
  return [...new Set(permissions)].filter((key) => KNOWN_KEYS.has(key));
}

/** Every active key of one scope plus `shared`: what that scope's owner role holds. */
export function ownerPermissionKeys(scopeType: "tenant" | "office"): string[] {
  return MOCK_PERMISSIONS.filter(
    (item) => item.scopeType === scopeType || item.scopeType === "shared"
  ).map((item) => item.key);
}

/**
 * Sorts out the keys Qrew's CreateCustomRole / UpdateCustomRole refuse: unknown, owner-only, or of
 * another scope (a custom role holds keys of its own scope plus `shared`).
 */
export function findInvalidRolePermissions(
  permissions: readonly string[],
  scopeType: "tenant" | "office"
): { readonly unknown: string[]; readonly ownerOnly: string[]; readonly ineligible: string[] } {
  const unknown: string[] = [];
  const ownerOnly: string[] = [];
  const ineligible: string[] = [];
  for (const key of permissions) {
    const item = CATALOG_BY_KEY.get(key);
    if (!item || !item.isActive) unknown.push(key);
    else if (OWNER_ONLY_PERMISSION_KEYS.has(key)) ownerOnly.push(key);
    else if (item.scopeType !== scopeType && item.scopeType !== "shared") ineligible.push(key);
  }
  return { unknown, ownerOnly, ineligible };
}
