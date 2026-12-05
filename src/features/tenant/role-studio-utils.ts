import type { RoleStudioScopeType, TenantStudioRole } from "@/lib/types";
import defaultPermissionsJson from "./permissions.json";

export type PermissionScopeType = "platform" | "tenant" | "office" | "shared";
export type RoleScope = "tenant" | "office";
export type EditorTab = "display" | "permissions";

export interface PermissionCatalogItem {
  readonly catalogCode: string;
  readonly key: string;
  readonly scopeType: PermissionScopeType;
  readonly moduleKey: string;
  readonly description: string;
  readonly isActive: boolean;
}

export interface RoleDraft {
  readonly name: string;
  readonly key: string;
  readonly color: string;
  readonly scopeType: RoleScope;
  readonly officeId: string;
  readonly permissions: readonly string[];
}

export const ROLE_COLORS = [
  "#5865f2",
  "#57f287",
  "#fee75c",
  "#eb459e",
  "#ed4245",
  "#3ba55c",
  "#faa61a",
  "#9b59b6",
  "#1abc9c",
  "#e67e22",
] as const;

export const EMPTY_ROLE_DRAFT: RoleDraft = {
  name: "",
  key: "",
  color: ROLE_COLORS[0],
  scopeType: "tenant",
  officeId: "",
  permissions: [],
};

export const STORAGE_CUSTOM_PERMS_KEY = "qrew_tenant_custom_permissions_v1";

export function roleColor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return ROLE_COLORS[hash % ROLE_COLORS.length] ?? ROLE_COLORS[0];
}

export function resolveRoleColor(role: Pick<TenantStudioRole, "key" | "color">): string {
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

export function isEligible(
  perm: PermissionCatalogItem,
  scopeType: RoleScope | RoleStudioScopeType
): boolean {
  if (!perm.isActive || perm.key === "tenant.owner.transfer") return false;
  if (scopeType === "office") return perm.scopeType === "office" || perm.scopeType === "shared";
  return perm.scopeType !== "platform";
}

export function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((item) => set.has(item));
}

export function draftFromRole(role: TenantStudioRole): RoleDraft {
  return {
    name: role.name,
    key: role.key,
    color: resolveRoleColor(role),
    scopeType: role.scopeType === "office" ? "office" : "tenant",
    officeId: role.officeId ?? "",
    permissions: [...role.permissions],
  };
}

export function isValidScope(value: unknown): value is PermissionScopeType {
  return value === "platform" || value === "tenant" || value === "office" || value === "shared";
}

export function normalizePermissionsPayload(raw: unknown): PermissionCatalogItem[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { permissions?: unknown }).permissions)
      ? (raw as { permissions: unknown[] }).permissions
      : null;

  if (!list) {
    throw new Error('JSON must be an array of permissions or an object with a "permissions" array.');
  }

  const normalized: PermissionCatalogItem[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const key = typeof record.key === "string" ? record.key.trim() : "";
    if (!key) continue;

    normalized.push({
      catalogCode:
        typeof record.catalogCode === 'string' && record.catalogCode.trim()
          ? record.catalogCode.trim()
          : `CUSTOM_${String(i + 1).padStart(4, "0")}`,
      key,
      scopeType: isValidScope(record.scopeType) ? record.scopeType : "tenant",
      moduleKey:
        typeof record.moduleKey === "string" && record.moduleKey.trim()
          ? record.moduleKey.trim()
          : "Custom",
      description:
        typeof record.description === "string" && record.description.trim()
          ? record.description.trim()
          : `Permission for ${key}`,
      isActive: typeof record.isActive === "boolean" ? record.isActive : true,
    });
  }

  if (normalized.length === 0) {
    throw new Error(
      'No valid permission objects (with a non-empty "key") were found in the JSON.'
    );
  }

  return normalized;
}

export function mergePermissions(
  base: readonly PermissionCatalogItem[],
  incoming: readonly PermissionCatalogItem[]
): PermissionCatalogItem[] {
  const map = new Map<string, PermissionCatalogItem>();
  for (const item of base) map.set(item.key, item);
  for (const item of incoming) map.set(item.key, item);
  return [...map.values()];
}

export function getBundledPermissions(): PermissionCatalogItem[] {
  return normalizePermissionsPayload(defaultPermissionsJson);
}
