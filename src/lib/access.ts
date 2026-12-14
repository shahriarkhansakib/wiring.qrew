import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";

export type AccessCheckReason = "no-grant" | "not-entitled" | "expired" | "loading";

export type AccessCheckResult =
  | { allowed: true; reason?: undefined }
  | { allowed: false; reason: AccessCheckReason };

export interface CanOptions {
  /** Override the office module this check needs (`null` disables module gating). */
  requiredModule?: string | null;
}

/** Qrew's commerce keys work only in an office with the `commerce` module. */
function moduleFor(permission: PermissionKey): string | null {
  return permission.startsWith("office.commerce.") ? "commerce" : null;
}

function eqId(a: string | undefined | null, b: string | undefined | null): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Evaluates hierarchical scope containment (`platform` → `tenant` → `office` → `department` / `member`).
 * Lower scopes never cover higher scopes, and cross-tenant/cross-office grants never leak.
 */
export function scopeCovers(grant: AccessScope, target: AccessScope): boolean {
  switch (grant.type) {
    case "platform":
      return true;
    case "tenant":
      return (
        (target.type === "tenant" ||
          target.type === "office" ||
          target.type === "department" ||
          target.type === "member") &&
        eqId(grant.tenantId, target.tenantId)
      );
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
 * Returns `true` when `snapshot.expiresAt` is missing/malformed or at/before `now`.
 */
export function isAccessSnapshotExpired(
  snapshot: AccessSnapshotDto,
  now: Date | number = Date.now()
): boolean {
  const nowMs = typeof now === "number" ? now : now.getTime();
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
  now: Date | number = Date.now(),
  options?: CanOptions
): AccessCheckResult {
  if (!snapshot) {
    return { allowed: false, reason: "loading" };
  }

  if (isAccessSnapshotExpired(snapshot, now)) {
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
    const isEntitled = snapshot.entitlements.some(
      (entitlement) =>
        "officeId" in scope &&
        eqId(entitlement.tenantId, scope.tenantId) &&
        eqId(entitlement.officeId, scope.officeId) &&
        entitlement.modules.includes(requiredModule)
    );
    if (!isEntitled) {
      return { allowed: false, reason: "not-entitled" };
    }
  }

  return { allowed: true };
}
