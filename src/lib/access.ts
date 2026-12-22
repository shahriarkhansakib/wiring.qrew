import type { AccessScope, AccessSnapshotDto, OfficeModuleKey, PermissionKey } from "@/contracts";

export type AccessCheckReason = "no-grant" | "not-entitled" | "expired" | "loading";

export type AccessCheckResult =
  | { allowed: true; reason?: undefined }
  | { allowed: false; reason: AccessCheckReason };

export interface CanOptions {
  /** Override the office module(s) this check needs (`null` disables module gating). */
  requiredModule?: string | readonly string[] | null;
}

const PERMISSION_MODULE_PREFIXES: ReadonlyArray<readonly [string, OfficeModuleKey]> = [
  ["office.commerce.product.", "products"],
  ["office.commerce.stock.", "inventory"],
  ["office.commerce.order.", "orders"],
  ["office.commerce.fulfillment.", "orders"],
  ["office.commerce.courier.", "orders"],
  ["office.commerce.supplier.", "suppliers"],
  ["office.commerce.channel.", "channels"],
  ["office.ops.file.", "ops_files"],
  ["office.custom_field.", "custom_fields"],
  ["office.invoice_template.", "invoice_templates"],
  ["office.invoice.", "invoices"],
  ["office.wallet.", "wallets"],
  ["office.requisition.", "wallets"],
  ["office.expense.", "expenses"],
  ["office.expense_category.", "expenses"],
  ["office.finance.ledger.", "finances"],
  ["office.finance.payment_methods.", "finances"],
];

/** Maps an office permission key to the atomic module key it requires, or `null` for core permissions. */
function moduleFor(permission: PermissionKey): OfficeModuleKey | null {
  for (const [prefix, moduleKey] of PERMISSION_MODULE_PREFIXES) {
    if (permission.startsWith(prefix)) {
      return moduleKey;
    }
  }
  return null;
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

  const requiredModule =
    options?.requiredModule !== undefined ? options.requiredModule : moduleFor(permission);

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
