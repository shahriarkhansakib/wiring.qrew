import type { AccessScope, AccessSnapshotDto, AnyOfficeModuleKey, PermissionKey } from "@/contracts";

export type AccessCheckReason = "no-grant" | "not-entitled" | "expired" | "loading";

export type AccessCheckResult =
  | { allowed: true; reason?: undefined }
  | { allowed: false; reason: AccessCheckReason };

export interface CanOptions {
  /** Override the office module(s) this check needs (`null` disables module gating). */
  requiredModule?: string | readonly string[] | null;
}

/*
 * The module each office permission belongs to, copied from Qrew's
 * `apps/api/src/modules/authz/domain/permission-modules.ts` (ADR-0011 section 5). A permission
 * that is not listed is core and needs no module.
 */
const OFFICE_MODULE_PERMISSIONS: Readonly<Partial<Record<AnyOfficeModuleKey, readonly string[]>>> = {
  members: [
    "office.member.add",
    "office.member.remove",
    "office.member.update",
    "office.member.assign_role",
  ],
  roles: [
    "office.role.create",
    "office.role.update",
    "office.role.delete",
    "office.role.grant_permission",
    "office.role.revoke_permission",
  ],
  clients: [
    "office.client.read",
    "office.client.create",
    "office.client.update",
    "office.client.archive",
    "office.client.import",
    "office.client.export",
  ],
  quotations: [
    "office.finance.quote.read",
    "office.finance.quote.create",
    "office.finance.quote.update",
    "office.finance.quote.send",
    "office.finance.quote.convert_invoice",
    "office.finance.quote.void",
  ],
  products: [
    "office.commerce.product.read",
    "office.commerce.product.create",
    "office.commerce.product.update",
    "office.commerce.product.archive",
    "office.commerce.variant.read",
    "office.commerce.variant.create",
    "office.commerce.variant.update",
    "office.commerce.variant.set_price",
    "office.commerce.variant.archive",
  ],
  inventory: [
    "office.commerce.warehouse.read",
    "office.commerce.warehouse.create",
    "office.commerce.warehouse.update",
    "office.commerce.warehouse.archive",
    "office.commerce.stock.read",
    "office.commerce.stock.receive",
    "office.commerce.stock.adjust",
    "office.commerce.stock.transfer",
    "office.commerce.stock.read_movements",
    "office.commerce.stock_alert.read",
    "office.commerce.stock_alert.set_threshold",
    "office.commerce.stock_alert.acknowledge",
  ],
  suppliers: [
    "office.commerce.purchase_order.read",
    "office.commerce.purchase_order.create_draft",
    "office.commerce.purchase_order.update_draft",
    "office.commerce.purchase_order.approve",
    "office.commerce.purchase_order.send",
    "office.commerce.supplier.read",
    "office.commerce.supplier.create",
    "office.commerce.supplier.update",
    "office.commerce.supplier.archive",
  ],
  orders: [
    "office.commerce.order.read",
    "office.commerce.order.create",
    "office.commerce.order.update",
    "office.commerce.order.cancel",
    "office.commerce.order.export",
  ],
  delivery: [
    "office.commerce.fulfillment.read",
    "office.commerce.fulfillment.pick",
    "office.commerce.fulfillment.pack",
    "office.commerce.fulfillment.dispatch",
    "office.commerce.courier.read",
    "office.commerce.courier.configure",
    "office.commerce.courier.book",
    "office.commerce.courier.cancel_booking",
  ],
  channels: [
    "office.commerce.channel.read",
    "office.commerce.channel.connect",
    "office.commerce.channel.disconnect",
    "office.commerce.channel.map_sku",
    "office.commerce.channel.sync",
  ],
  ops_files: [
    "office.ops.file.read",
    "office.ops.file.create",
    "office.ops.file.update",
    "office.ops.file.archive",
    "office.ops.file.advance_stage",
    "office.ops.file.complete",
    "office.ops.file.cancel",
    "office.ops.file.stages.configure",
  ],
  reviews: ["office.commerce.review.moderate"],
  workspace_tasks: [
    "office.workspace.read",
    "office.workspace.task.read",
    "office.workspace.task.create",
    "office.workspace.task.update",
    "office.workspace.activity.read",
  ],
  theme: ["office.theme.read", "office.theme.update"],
  dashboard_config: ["office.dashboard_config.read", "office.dashboard_config.update"],
  wallets: [
    "office.wallet.read",
    "office.wallet.read_all",
    "office.wallet.create",
    "office.wallet.settle",
    "office.wallet.adjust",
    "office.requisition.read",
    "office.requisition.read_all",
    "office.requisition.create",
    "office.requisition.approve",
    "office.requisition.reject",
    "office.requisition.disburse",
  ],
  expenses: [
    "office.expense.read",
    "office.expense.read_all",
    "office.expense.create",
    "office.expense.void",
    "office.expense.receipt.upload",
    "office.expense.receipt.read",
    "office.expense.receipt.delete",
    "office.expense_category.read",
    "office.expense_category.manage",
  ],
  finances: [
    "office.finance.ledger.read",
    "office.finance.ledger.record_payment",
    "office.finance.ledger.void_payment",
    "office.finance.payment_methods.manage",
    "office.finance.ledger.adjust",
  ],
  invoices: [
    "office.invoice.general.create",
    "office.invoice.file.create",
    "office.invoice.general.update",
    "office.invoice.file.update",
    "office.invoice.general.issue",
    "office.invoice.file.issue",
    "office.invoice.general.revise.values",
    "office.invoice.file.revise.values",
    "office.invoice.general.revise.structure",
    "office.invoice.file.revise.structure",
    "office.invoice.general.void",
    "office.invoice.file.void",
    "office.invoice.read",
    "office.invoice.export",
    "office.invoice.number.type",
    "office.invoice.rows.reserved",
    "office.invoice.rows.custom",
    "office.invoice.rows.arrange",
    "office.invoice.structure.formulas",
    "office.invoice.structure.sections",
    "office.invoice.structure.columns",
  ],
  invoice_templates: [
    "office.invoice_template.read",
    "office.invoice_template.create",
    "office.invoice_template.archive",
    "office.invoice_template.publish",
    "office.invoice_template.numbering",
    "office.invoice_template.layout",
    "office.invoice_template.rows",
    "office.invoice_template.reserved_items",
    "office.invoice_template.header_fields",
  ],
};

const MODULE_BY_PERMISSION: ReadonlyMap<string, AnyOfficeModuleKey> = new Map(
  Object.entries(OFFICE_MODULE_PERMISSIONS).flatMap(([moduleKey, keys]) =>
    keys.map((key) => [key, moduleKey as AnyOfficeModuleKey] as const)
  )
);

/** The module an office permission needs, or `null` for core permissions. */
export function moduleOfPermission(permission: PermissionKey): AnyOfficeModuleKey | null {
  return MODULE_BY_PERMISSION.get(permission) ?? null;
}

function eqId(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Evaluates scope containment: `platform` covers everything, `office` covers its departments and
 * members, and `tenant` covers only itself (ADR-0011). Lower scopes never cover higher ones.
 */
export function scopeCovers(grant: AccessScope, target: AccessScope): boolean {
  switch (grant.type) {
    case "platform":
      return true;
    case "tenant":
      // ADR-0011: a tenant role never opens an office, department or member page.
      return target.type === "tenant" && eqId(grant.tenantId, target.tenantId);
    case "office":
      return (
        (target.type === "office" || target.type === "department" || target.type === "member") &&
        eqId(grant.tenantId, target.tenantId) &&
        eqId(grant.officeId, target.officeId)
      );
    case "department":
      return (
        target.type === "department" &&
        eqId(grant.tenantId, target.tenantId) &&
        eqId(grant.officeId, target.officeId) &&
        eqId(grant.departmentId, target.departmentId)
      );
    case "member": {
      if (target.type !== "member") return false;
      if (!eqId(grant.userId, target.userId)) return false;
      if (grant.tenantId && !eqId(grant.tenantId, target.tenantId)) return false;
      if (grant.officeId && !eqId(grant.officeId, target.officeId)) return false;
      return true;
    }
  }
}

/**
 * Returns the server-issued lifetime (`expiresAt - issuedAt`) in ms, or `null` when malformed.
 */
export function getAccessSnapshotTtlMs(snapshot: AccessSnapshotDto): number | null {
  const issuedMs = Date.parse(snapshot.issuedAt);
  const expiresMs = Date.parse(snapshot.expiresAt);
  if (Number.isNaN(issuedMs) || Number.isNaN(expiresMs)) return null;
  return expiresMs - issuedMs;
}

/**
 * Returns remaining lifetime in ms using the server's TTL (`expiresAt - issuedAt`) measured
 * from `receivedAtMs` (client `dataUpdatedAt`), immune to client-vs-server clock skew.
 */
export function getAccessSnapshotRemainingMs(
  snapshot: AccessSnapshotDto,
  receivedAtMs: number,
  nowMs: number
): number {
  const ttlMs = getAccessSnapshotTtlMs(snapshot);
  if (ttlMs === null || ttlMs <= 0) return 0;
  if (receivedAtMs <= 0) return ttlMs;
  return Math.max(0, receivedAtMs + ttlMs - nowMs);
}

/**
 * Returns `true` when `snapshot.expiresAt` is missing/malformed or at/before `now`.
 */
export function isAccessSnapshotExpired(
  snapshot: AccessSnapshotDto,
  now?: Date | number
): boolean {
  const resolvedNow = now ?? Date.now();
  const nowMs = typeof resolvedNow === "number" ? resolvedNow : resolvedNow.getTime();
  const expiresMs = Date.parse(snapshot.expiresAt);
  return Number.isNaN(expiresMs) || nowMs >= expiresMs;
}

/**
 * Pure fail-closed authorization check against a host-flattened `AccessSnapshotDto`.
 * Evaluates only explicit grants and the office's enabled modules; never infers role inheritance.
 */
export function can(
  snapshot: AccessSnapshotDto | null | undefined,
  permission: PermissionKey,
  scope: AccessScope,
  now?: Date | number,
  options?: CanOptions
): AccessCheckResult {
  if (!snapshot) {
    return { allowed: false, reason: "loading" };
  }

  if (isAccessSnapshotExpired(snapshot, now ?? Date.now())) {
    return { allowed: false, reason: "expired" };
  }

  const hasGrant = snapshot.grants.some(
    (grant) => scopeCovers(grant.scope, scope) && grant.permissions.includes(permission)
  );
  if (!hasGrant) {
    return { allowed: false, reason: "no-grant" };
  }

  // A member target outside any office has no modules to check.
  const officeless = scope.type === "member" && !scope.officeId;
  const requiredModule = officeless
    ? null
    : options?.requiredModule !== undefined
      ? options.requiredModule
      : moduleOfPermission(permission);

  if (requiredModule) {
    const requiredModules = Array.isArray(requiredModule) ? requiredModule : [requiredModule];
    const isEntitled = requiredModules.every((modKey) =>
      snapshot.entitlements.some(
        (entitlement) =>
          "officeId" in scope &&
          eqId(entitlement.tenantId, scope.tenantId) &&
          eqId(entitlement.officeId, scope.officeId) &&
          entitlement.modules.includes(modKey)
      )
    );
    if (!isEntitled) {
      return { allowed: false, reason: "not-entitled" };
    }
  }

  return { allowed: true };
}

/**
 * Whether the snapshot lets this session into an office at all: an office grant there (an active
 * assignment whose role holds something) or a platform grant. A tenant grant never does.
 */
export function hasOfficeAccess(
  snapshot: AccessSnapshotDto | null | undefined,
  officeId: string
): boolean {
  return Boolean(
    snapshot?.grants.some(
      (grant) =>
        grant.permissions.length > 0 &&
        (grant.scope.type === "platform" ||
          (grant.scope.type === "office" && eqId(grant.scope.officeId, officeId)))
    )
  );
}

/** Whether any role of this session reaches anything in the tenant. */
export function hasAnyTenantGrant(
  snapshot: AccessSnapshotDto | null | undefined,
  tenantId: string
): boolean {
  return Boolean(
    snapshot?.grants.some(
      (grant) =>
        grant.scope.type === "platform" ||
        ((grant.scope.type === "tenant" || grant.scope.type === "office") &&
          eqId(grant.scope.tenantId, tenantId))
    )
  );
}
