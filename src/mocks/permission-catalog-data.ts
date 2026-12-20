import {
  PermissionCatalogItemDtoSchema,
  PROPOSED_PERMISSION_KEYS,
  type PermissionCatalogItemDto,
} from "@/contracts";
import qrewPermissions from "./qrew-permissions.json";

/** Qrew's `PERMISSION_CATALOG_VERSION`. */
export const PERMISSION_CATALOG_VERSION = "3.0.0";

type ProposedKey = (typeof PROPOSED_PERMISSION_KEYS)[number];

/** Module and description for any remaining proposed keys (Qrew#23). */
const PROPOSED_DETAILS: Record<string, readonly [moduleKey: string, description: string]> = {};

/**
 * What `GET /api/v1/permissions` serves: Qrew's active catalog entries (copied into
 * `qrew-permissions.json` from Qrew `a93569d`; never add keys there by hand) followed by any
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

/**
 * Validates that every permission key exists in the active catalog and is eligible for the role's
 * scope (mirroring Qrew's CreateCustomRole / UpdateCustomRole rules).
 */
export function findInvalidRolePermissions(
  permissions: readonly string[],
  scopeType: "tenant" | "office"
): { readonly unknown: string[]; readonly ineligible: string[] } {
  const unknown: string[] = [];
  const ineligible: string[] = [];
  for (const key of permissions) {
    const item = CATALOG_BY_KEY.get(key);
    if (!item || !item.isActive) {
      unknown.push(key);
      continue;
    }
    if (key === "tenant.owner.transfer") {
      ineligible.push(key);
      continue;
    }
    if (scopeType === "office" && item.scopeType !== "office" && item.scopeType !== "shared") {
      ineligible.push(key);
      continue;
    }
    if (scopeType === "tenant" && item.scopeType === "platform") {
      ineligible.push(key);
    }
  }
  return { unknown, ineligible };
}
