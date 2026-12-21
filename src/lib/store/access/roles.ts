import { ACCESS_SEED } from "../../seed/access";
import type {
  CreateOfficeRoleInput,
  RoleDefinition,
  RolesByLevel,
  UpdateOfficeRoleInput,
} from "../../types/access";
import { uuidV7 } from "../../uuid-v7";
import { cloneValue, type StoreContext } from "../context";

/** Qrew's foundation keys, the only current keys written with a colon. */
const FOUNDATION_KEY = /^(office:(create|list|read|manage)|tenant:(read|manage))$/;

/**
 * True for a role saved before Qrew's keys (#134): it holds a colon or underscore key. An empty list
 * is not old data, it is a role whose permissions were all revoked.
 */
function hasOldKeys(role: RoleDefinition): boolean {
  return (
    Array.isArray(role.permissions) &&
    role.permissions.some((perm) => !perm.includes(".") && !FOUNDATION_KEY.test(perm))
  );
}

/** Qrew#130 replaced the `office.finance.invoice*` keys. `send` has no successor. */
const REPLACED_INVOICE_KEYS: Readonly<Record<string, string | null>> = {
  "office.finance.invoice.read": "office.invoice.read",
  "office.finance.invoice.create": "office.invoice.general.create",
  "office.finance.invoice.update": "office.invoice.general.update",
  "office.finance.invoice.issue": "office.invoice.general.issue",
  "office.finance.invoice.void": "office.invoice.general.void",
  "office.finance.invoice.download": "office.invoice.export",
  "office.finance.invoice.send": null,
  "office.finance.invoice_template.read": "office.invoice_template.read",
  "office.finance.invoice_template.create": "office.invoice_template.create",
  "office.finance.invoice_template.update": "office.invoice_template.layout",
  "office.finance.invoice_template.delete": "office.invoice_template.archive",
  "office.finance.invoice_template.author_formula": "office.invoice_template.rows",
};

/**
 * Qrew#95 renamed `office.crm.contact.*` to `office.client.*` and removed the CRM activity, pipeline
 * and deal keys, and Qrew#130 replaced the invoice keys. Roles saved in the browser before that
 * carry the old keys.
 */
// `import` and `export` are renamed too: Qrew's catalog keeps them as `office.client.import` and `office.client.export`.
export function migrateRenamedOfficePermissions(permissions: string[]): string[] {
  const next: string[] = [];
  for (const perm of permissions) {
    if (/^office\.crm\.(activity|pipeline|deal)\./.test(perm)) continue;
    const replaced = REPLACED_INVOICE_KEYS[perm];
    if (replaced === null) continue;
    const renamed = replaced ?? perm.replace(/^office\.crm\.contact\./, "office.client.");
    if (!next.includes(renamed)) next.push(renamed);
  }
  return next;
}

export function upgradeLegacyOfficeRoles(officeRoles?: RoleDefinition[]): RoleDefinition[] {
  const defaults = cloneValue(ACCESS_SEED.roles.office || []);
  if (!Array.isArray(officeRoles) || officeRoles.length === 0) {
    return defaults;
  }

  const defaultById = new Map(defaults.map((role) => [role.id, role]));
  return officeRoles.map((stored) => {
    const role: RoleDefinition = Array.isArray(stored.permissions)
      ? { ...stored, permissions: migrateRenamedOfficePermissions(stored.permissions) }
      : stored;
    const def = defaultById.get(role.id);
    if (!def) {
      return {
        ...role,
        scopeType: role.scopeType || "office",
        isSystem: Boolean(role.isSystem),
        color: role.color || "#5865F2",
      };
    }
    return {
      ...def,
      ...role,
      permissions: hasOldKeys(role) ? def.permissions : role.permissions,
      key: role.key || def.key,
      scopeType: role.scopeType || def.scopeType || "office",
      isSystem: role.isSystem !== undefined ? role.isSystem : def.isSystem,
      color: role.color || def.color,
    };
  });
}

function ensureOfficeRolesReady(ctx: StoreContext): RoleDefinition[] {
  const current = ctx.data.roles.office;
  const isCurrent =
    Array.isArray(current) &&
    current.length > 0 &&
    current.every(
      (role) =>
        role.scopeType &&
        role.color &&
        role.isSystem !== undefined &&
        !(role.isSystem && hasOldKeys(role)) &&
        !role.permissions?.some((perm) => perm.startsWith("office.crm.") || perm in REPLACED_INVOICE_KEYS),
    );

  if (!isCurrent) {
    ctx.data.roles.office = upgradeLegacyOfficeRoles(current);
  }
  return ctx.data.roles.office;
}

export function getRoles(ctx: StoreContext, level?: string): RoleDefinition[] | RolesByLevel {
  if (level === "office") {
    ensureOfficeRolesReady(ctx);
  }
  if (level && ctx.data.roles[level]) {
    return ctx.data.roles[level];
  }
  return ctx.data.roles;
}

export function getOfficeRoles(
  ctx: StoreContext,
  officeId?: string | null,
  tenantId?: string | null,
): RoleDefinition[] {
  const roles = ensureOfficeRolesReady(ctx);
  return roles.filter((role) => {
    if (role.isSystem) return true;
    if (tenantId && role.tenantId && role.tenantId !== tenantId) return false;
    if (officeId && role.officeId && role.officeId !== officeId) return false;
    return true;
  });
}

export function getOfficeRoleById(ctx: StoreContext, roleId: string): RoleDefinition | null {
  const roles = ensureOfficeRolesReady(ctx);
  return roles.find((r) => r.id === roleId) || null;
}

export function createOfficeRole(ctx: StoreContext, input: CreateOfficeRoleInput): RoleDefinition {
  const cleanName = (input.name || "").trim();
  if (!cleanName) throw new Error("Role name is required.");

  ensureOfficeRolesReady(ctx);

  const existing = getOfficeRoles(ctx, input.officeId, input.tenantId).find(
    (r) => r.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (existing) {
    throw new Error(`An office role named "${cleanName}" already exists in this workspace.`);
  }

  const cleanKey =
    (input.key || "").trim() ||
    cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") ||
    "custom_role";
  const rawColor = (input.color || "").trim();
  const cleanColor = /^#[0-9a-f]{6}$/i.test(rawColor) ? rawColor.toUpperCase() : "#5865F2";
  const uniquePerms = Array.from(
    new Set((input.permissions || []).filter((p) => typeof p === "string" && p.trim())),
  );

  const newRole: RoleDefinition = {
    id: uuidV7(),
    key: cleanKey,
    name: cleanName,
    description:
      (input.description || "").trim() ||
      `Custom office-scoped role holding ${uniquePerms.length} permissions.`,
    scopeType: "office",
    isSystem: false,
    color: cleanColor,
    ...(input.tenantId ? { tenantId: input.tenantId } : {}),
    ...(input.officeId ? { officeId: input.officeId } : {}),
    permissions: uniquePerms,
  };

  ctx.data.roles.office.push(newRole);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE_ROLE",
    "Office Role",
    input.officeId || input.tenantId || "office",
    `Created custom office role "${newRole.name}" (${newRole.key}) with ${uniquePerms.length} permissions`,
  );
  ctx.save();
  return newRole;
}

export function updateOfficeRole(
  ctx: StoreContext,
  roleId: string,
  updates: UpdateOfficeRoleInput,
): RoleDefinition {
  const roles = ensureOfficeRolesReady(ctx);
  const role = roles.find((r) => r.id === roleId);
  if (!role) throw new Error("Office role not found.");

  const oldName = role.name;
  if (updates.name !== undefined) {
    const nextName = updates.name.trim();
    if (!nextName) throw new Error("Role name cannot be empty.");
    if (role.isSystem && nextName !== role.name) {
      throw new Error(`System role "${role.name}" cannot be renamed.`);
    }
    if (!role.isSystem && nextName.toLowerCase() !== oldName.toLowerCase()) {
      const collision = getOfficeRoles(ctx, role.officeId, role.tenantId).find(
        (r) => r.id !== role.id && r.name.toLowerCase() === nextName.toLowerCase(),
      );
      if (collision) {
        throw new Error(`Another office role named "${nextName}" already exists.`);
      }
      role.name = nextName;
      role.key =
        nextName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "") || role.key;

      ctx.data.officeStaff.forEach((os) => {
        const scopeMatches =
          (!role.officeId || os.officeId === role.officeId) &&
          (!role.tenantId || os.tenantId === role.tenantId);
        if (scopeMatches && os.officeRole === oldName) {
          os.officeRole = nextName;
        }
      });
    }
  }

  if (updates.description !== undefined) {
    role.description = updates.description.trim();
  }

  if (updates.color !== undefined) {
    const rawColor = updates.color.trim();
    if (/^#[0-9a-f]{6}$/i.test(rawColor)) {
      role.color = rawColor.toUpperCase();
    }
  }

  if (updates.permissions !== undefined) {
    role.permissions = Array.from(
      new Set(updates.permissions.filter((p) => typeof p === "string" && p.trim())),
    );
  }

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE_ROLE",
    "Office Role",
    role.officeId || role.tenantId || role.id,
    `Updated office role "${role.name}" (${role.permissions.length} granted permissions)`,
  );
  ctx.save();
  return role;
}

export function duplicateOfficeRole(
  ctx: StoreContext,
  roleId: string,
  tenantId?: string,
  officeId?: string,
): RoleDefinition {
  const source = getOfficeRoleById(ctx, roleId);
  if (!source) throw new Error("Source office role not found.");

  const existingNames = new Set(
    getOfficeRoles(ctx, officeId || source.officeId, tenantId || source.tenantId).map((r) =>
      r.name.toLowerCase(),
    ),
  );
  let candidate = `${source.name} (Copy)`;
  let suffix = 2;
  while (existingNames.has(candidate.toLowerCase())) {
    candidate = `${source.name} (Copy ${suffix})`;
    suffix += 1;
  }

  return createOfficeRole(ctx, {
    name: candidate,
    description: source.description,
    color: source.color || "#5865F2",
    tenantId: tenantId || source.tenantId,
    officeId: officeId || source.officeId,
    permissions: [...source.permissions],
  });
}

export function deleteOfficeRole(
  ctx: StoreContext,
  roleId: string,
  fallbackRoleName = "Office Staff",
): { deletedId: string; deletedName: string; reassignedCount: number; fallbackRoleName: string } {
  const roles = ensureOfficeRolesReady(ctx);
  const idx = roles.findIndex((r) => r.id === roleId);
  if (idx === -1) throw new Error("Office role not found.");

  const role = roles[idx];
  if (role.isSystem) {
    throw new Error(`System role "${role.name}" cannot be deleted.`);
  }

  const fallback =
    roles.find((r) => r.id !== roleId && r.name.toLowerCase() === fallbackRoleName.toLowerCase()) ||
    roles.find((r) => r.id !== roleId && r.isSystem);
  const resolvedFallbackName = fallback ? fallback.name : "Office Staff";

  let reassignedCount = 0;
  ctx.data.officeStaff.forEach((os) => {
    const scopeMatches =
      (!role.officeId || os.officeId === role.officeId) &&
      (!role.tenantId || os.tenantId === role.tenantId);
    if (scopeMatches && os.officeRole === role.name) {
      os.officeRole = resolvedFallbackName;
      reassignedCount += 1;
    }
  });

  roles.splice(idx, 1);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE_ROLE",
    "Office Role",
    role.officeId || role.tenantId || roleId,
    `Deleted custom office role "${role.name}"${reassignedCount > 0 ? ` and reassigned ${reassignedCount} member(s) to ${resolvedFallbackName}` : ""}`,
  );
  ctx.save();

  return {
    deletedId: roleId,
    deletedName: role.name,
    reassignedCount,
    fallbackRoleName: resolvedFallbackName,
  };
}

export function resetOfficeRoleToDefault(ctx: StoreContext, roleId: string): RoleDefinition {
  const roles = ensureOfficeRolesReady(ctx);
  const role = roles.find((r) => r.id === roleId);
  if (!role) throw new Error("Office role not found.");

  const defaultDef = (ACCESS_SEED.roles.office || []).find((d) => d.id === roleId);
  if (!defaultDef) {
    throw new Error(`Role "${role.name}" does not have a factory baseline.`);
  }

  role.description = defaultDef.description;
  role.color = defaultDef.color;
  role.permissions = [...defaultDef.permissions];

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "RESET_ROLE",
    "Office Role",
    roleId,
    `Reset system office role "${role.name}" to factory baseline (${role.permissions.length} permissions)`,
  );
  ctx.save();
  return role;
}

export function getAssignedCountForRole(
  ctx: StoreContext,
  roleName: string,
  level: string,
  officeId?: string,
): number {
  if (level === "platform") {
    return ctx.data.users.filter((u) => u.platformRole === roleName).length;
  }
  if (level === "tenant") {
    return ctx.data.tenantMembers.filter((tm) => tm.tenantRole === roleName).length;
  }
  if (level === "office") {
    return ctx.data.officeStaff.filter(
      (os) => os.officeRole === roleName && (!officeId || os.officeId === officeId),
    ).length;
  }
  return 0;
}
