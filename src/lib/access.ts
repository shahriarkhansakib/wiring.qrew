import {
  PERMISSION_REQUIRED_FEATURES,
  type AccessCheckReason,
  type AccessScope,
  type AccessSnapshotDto,
  type PermissionKey,
} from "@/contracts";

export type AccessCheckResult =
  | { allowed: true; reason?: undefined }
  | { allowed: false; reason: AccessCheckReason };

export interface CanOptions {
  /** Override the default plan feature requirement for this permission check (`null` disables gating). */
  requiredFeature?: string | null;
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
 * Pure fail-closed authorization check against a host-flattened `AccessSnapshotDto`.
 * Evaluates only explicit grants and tenant plan entitlements; never infers role inheritance.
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

  const nowMs = typeof now === "number" ? now : now.getTime();
  const expiresMs = Date.parse(snapshot.expiresAt);
  if (Number.isNaN(expiresMs) || nowMs >= expiresMs) {
    return { allowed: false, reason: "expired" };
  }

  const hasGrant = snapshot.grants.some(
    (grant) => scopeCovers(grant.scope, scope) && grant.permissions.includes(permission)
  );
  if (!hasGrant) {
    return { allowed: false, reason: "no-grant" };
  }

  const requiredFeature =
    options?.requiredFeature !== undefined
      ? options.requiredFeature
      : (PERMISSION_REQUIRED_FEATURES[permission] ?? null);

  if (requiredFeature) {
    const tenantId = "tenantId" in scope ? scope.tenantId : undefined;
    if (!tenantId) {
      return { allowed: false, reason: "not-entitled" };
    }
    const isEntitled = snapshot.entitlements.some(
      (entitlement) =>
        eqId(entitlement.tenantId, tenantId) && entitlement.features.includes(requiredFeature)
    );
    if (!isEntitled) {
      return { allowed: false, reason: "not-entitled" };
    }
  }

  return { allowed: true };
}
