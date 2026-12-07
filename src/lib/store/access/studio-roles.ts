import { ACCESS_SEED } from "../../seed/access";
import type { TenantStudioRole } from "../../types/access";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";

export function getTenantStudioRoles(ctx: StoreContext, tenantId: string): TenantStudioRole[] {
  if (!ctx.data.tenantStudioRoles || ctx.data.tenantStudioRoles.length === 0) {
    ctx.data.tenantStudioRoles = ctx.clone(ACCESS_SEED.tenantStudioRoles || []);
  }
  return ctx.data.tenantStudioRoles
    .filter((r) => r.isSystem || r.tenantId === null || r.tenantId === tenantId)
    .map((r) => ctx.clone(r));
}

export function createTenantStudioRole(
  ctx: StoreContext,
  tenantId: string,
  input: {
    name: string;
    key: string;
    color: string;
    scopeType: "tenant" | "office";
    officeId?: string | null;
    permissions: readonly string[];
  },
): TenantStudioRole {
  if (!ctx.data.tenantStudioRoles) {
    ctx.data.tenantStudioRoles = ctx.clone(ACCESS_SEED.tenantStudioRoles || []);
  }
  const cleanName = input.name.trim();
  const cleanKey = input.key.trim().toLowerCase();
  if (cleanName.length < 2 || cleanKey.length < 2) {
    throw new Error("Role name and role key must each be at least 2 characters.");
  }
  if (!/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(cleanKey)) {
    throw new Error("Role key must contain lowercase letters, numbers, hyphens, or underscores.");
  }
  const scopedExisting = getTenantStudioRoles(ctx, tenantId);
  if (scopedExisting.some((r) => r.key.toLowerCase() === cleanKey)) {
    throw new Error(`A role with key "${cleanKey}" already exists.`);
  }

  const created: TenantStudioRole = {
    id: uuidV7(),
    tenantId,
    officeId: input.scopeType === "office" && input.officeId ? input.officeId : null,
    scopeType: input.scopeType,
    key: cleanKey,
    name: cleanName,
    color: (input.color || "#5865f2").toLowerCase(),
    isSystem: false,
    permissions: [...new Set(input.permissions)],
    createdAt: new Date().toISOString(),
  };

  ctx.data.tenantStudioRoles = [created, ...ctx.data.tenantStudioRoles];
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE",
    "Tenant Role",
    tenantId,
    `Created custom role "${created.name}" (${created.key}) with ${created.permissions.length} permission(s)`,
  );
  ctx.save();
  return ctx.clone(created);
}

export function updateTenantStudioRole(
  ctx: StoreContext,
  tenantId: string,
  roleId: string,
  patch: {
    name?: string;
    color?: string;
    permissions?: readonly string[];
  },
): TenantStudioRole | null {
  if (!ctx.data.tenantStudioRoles) {
    ctx.data.tenantStudioRoles = ctx.clone(ACCESS_SEED.tenantStudioRoles || []);
  }
  const idx = ctx.data.tenantStudioRoles.findIndex(
    (r) => r.id === roleId && (r.tenantId === null || r.tenantId === tenantId),
  );
  if (idx === -1) return null;
  const existing = ctx.data.tenantStudioRoles[idx];
  if (existing.isSystem) {
    throw new Error("System preset roles are read-only.");
  }

  const oldName = existing.name;
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (nextName.length < 2) {
    throw new Error("Role name must be at least 2 characters.");
  }

  const updated: TenantStudioRole = {
    ...existing,
    name: nextName,
    color: patch.color !== undefined ? patch.color.toLowerCase() : existing.color,
    permissions:
      patch.permissions !== undefined ? [...new Set(patch.permissions)] : existing.permissions,
  };

  ctx.data.tenantStudioRoles = ctx.data.tenantStudioRoles.map((r, i) => (i === idx ? updated : r));

  // Keep member assignments synchronized if the custom role was renamed
  if (oldName !== updated.name) {
    ctx.data.tenantMembers.forEach((tm) => {
      if (tm.tenantId === tenantId && tm.tenantRole === oldName) {
        tm.tenantRole = updated.name;
      }
    });
  }

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE",
    "Tenant Role",
    tenantId,
    `Updated custom role "${updated.name}" (${updated.permissions.length} permission(s))`,
  );
  ctx.save();
  return ctx.clone(updated);
}

export function deleteTenantStudioRole(ctx: StoreContext, tenantId: string, roleId: string): boolean {
  if (!ctx.data.tenantStudioRoles) return false;
  const idx = ctx.data.tenantStudioRoles.findIndex(
    (r) => r.id === roleId && (r.tenantId === null || r.tenantId === tenantId),
  );
  if (idx === -1) return false;
  const target = ctx.data.tenantStudioRoles[idx];
  if (target.isSystem) {
    throw new Error("System preset roles cannot be deleted.");
  }

  ctx.data.tenantStudioRoles = ctx.data.tenantStudioRoles.filter((_, i) => i !== idx);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE",
    "Tenant Role",
    tenantId,
    `Deleted custom role "${target.name}"`,
  );
  ctx.save();
  return true;
}

export function getAssignableTenantRoles(
  ctx: StoreContext,
  tenantId: string,
): Array<{
  name: string;
  isCustom: boolean;
  color?: string | null;
  scopeType: string;
}> {
  const builtIns = [
    { name: "Tenant Member", isCustom: false, color: null, scopeType: "tenant" },
    { name: "Tenant Manager", isCustom: false, color: null, scopeType: "tenant" },
    { name: "Tenant Admin", isCustom: false, color: null, scopeType: "tenant" },
  ];
  const builtInNames = new Set(builtIns.map((b) => b.name.toLowerCase()));

  const customRoles = getTenantStudioRoles(ctx, tenantId)
    .filter((r) => !r.isSystem && !builtInNames.has(r.name.toLowerCase()))
    .map((r) => ({
      name: r.name,
      isCustom: true,
      color: r.color,
      scopeType: r.scopeType,
    }));

  return [...builtIns, ...customRoles];
}
