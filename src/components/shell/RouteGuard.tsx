"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { API_MODE, type ApiMode, useOfficeModules } from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { AccessDenied } from "@/components/ui";
import type { AccessDeniedReason } from "@/components/ui/access-denied";
import { hasAnyTenantGrant, hasOfficeAccess, type AccessCheckResult } from "@/lib/access";
import { isPublicAuthPath, isSigningOut, resolveSignInUrlForPath } from "@/lib/auth-redirect";
import { resolveHttpDisallowedViewRedirect } from "@/lib/http-route-availability";
import {
  evaluateRoutePolicy,
  getRoutePolicy,
  type RoutePolicyScopeParams,
} from "@/lib/route-policies";
import type { WorkspaceId } from "@/lib/types";
import type { AccessSnapshotDto } from "@/contracts";
import { OfficeAccessGate } from "./OfficeAccessGate";
import { RouteSuspenseFallback } from "./RouteSuspenseFallback";
import { TenantAccessDenied } from "./TenantAccessDenied";

export interface RouteGuardProps extends RoutePolicyScopeParams {
  workspace: WorkspaceId;
  view: string;
  isProfile?: boolean;
  tenantSlug?: string;
  officeSlug?: string;
  children: React.ReactNode;
}

const TENANT_SCOPED_WORKSPACES: ReadonlySet<WorkspaceId> = new Set([
  "tenant",
  "tenant-super-admin",
  "office",
  "office-admin",
  "office-config",
]);

/** Pages that need an assignment to the office, whatever the person's tenant role says. */
const ASSIGNED_OFFICE_WORKSPACES: ReadonlySet<WorkspaceId> = new Set([
  "office",
  "office-admin",
  "office-config",
]);

export function checkRouteGuardAccess(
  snapshot: AccessSnapshotDto | null,
  workspace: WorkspaceId,
  view: string,
  params: RoutePolicyScopeParams,
  isProfile: boolean = false
): AccessCheckResult {
  const policy = getRoutePolicy(workspace, view, isProfile);
  return evaluateRoutePolicy(policy, snapshot, params);
}

export function shouldRedirectUnauthenticated(
  apiMode: ApiMode,
  isLoading: boolean,
  snapshot: AccessSnapshotDto | null,
  currentPath: string,
  signingOut: boolean = false
): boolean {
  if (apiMode !== "http") return false;
  if (signingOut) return false;
  if (isLoading || snapshot !== null) return false;
  if (!currentPath || isPublicAuthPath(currentPath)) return false;
  return true;
}

/**
 * Enforces the route's declared `RouteAccessPolicy` against `AccessSnapshot` before rendering
 * workspace shell or page content. Unknown slugs are handled upstream by `RouteNotFound` (404).
 */
export function RouteGuard({
  workspace,
  view,
  isProfile = false,
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  deptId,
  userId,
  officeMode,
  children,
}: RouteGuardProps) {
  const router = useRouter();
  const { snapshot, isLoading, signInTenantSlug } = useAccess();

  const currentPath =
    typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "";
  const needsSignInRedirect = shouldRedirectUnauthenticated(
    API_MODE,
    isLoading,
    snapshot,
    currentPath,
    isSigningOut()
  );
  const httpFallbackRedirect =
    !needsSignInRedirect && !(isLoading && !snapshot)
      ? resolveHttpDisallowedViewRedirect(
          workspace,
          view,
          { tenantSlug, officeSlug },
          API_MODE,
          isProfile
        )
      : null;

  useEffect(() => {
    if (needsSignInRedirect) {
      router.replace(resolveSignInUrlForPath(currentPath, { tenantMemberSlug: signInTenantSlug }));
    } else if (httpFallbackRedirect) {
      router.replace(httpFallbackRedirect);
    }
  }, [needsSignInRedirect, httpFallbackRedirect, currentPath, router, signInTenantSlug]);

  const result = checkRouteGuardAccess(
    snapshot,
    workspace,
    view,
    { tenantId, officeId, deptId, userId, officeMode },
    isProfile
  );

  const isOfficeConfigModules =
    workspace === "office-config" &&
    view === "modules" &&
    !isProfile &&
    result.allowed &&
    Boolean(tenantId && officeId);
  const modulesQuery = useOfficeModules(
    isOfficeConfigModules ? (tenantId ?? "") : "",
    isOfficeConfigModules ? (officeId ?? "") : ""
  );

  if ((isLoading && !snapshot) || needsSignInRedirect || httpFallbackRedirect) {
    return <RouteSuspenseFallback />;
  }

  if (!result.allowed) {
    if (result.reason === "loading") {
      return <RouteSuspenseFallback />;
    }
    const denied = (reason: AccessDeniedReason) =>
      API_MODE === "http" && tenantSlug && TENANT_SCOPED_WORKSPACES.has(workspace) ? (
        <TenantAccessDenied tenantSlug={tenantSlug} officeSlug={officeSlug} reason={reason} />
      ) : (
        <AccessDenied reason={reason} />
      );
    if (result.reason === "no-grant" && !isProfile && snapshot && tenantId) {
      if (
        officeId &&
        ASSIGNED_OFFICE_WORKSPACES.has(workspace) &&
        !hasOfficeAccess(snapshot, officeId)
      ) {
        return <OfficeAccessGate tenantId={tenantId} officeId={officeId} render={denied} />;
      }
      if (
        (workspace === "tenant" || workspace === "tenant-super-admin") &&
        !hasAnyTenantGrant(snapshot, tenantId)
      ) {
        return denied("no-role");
      }
    }
    return denied(result.reason);
  }

  if (isOfficeConfigModules) {
    if (modulesQuery.isPending) {
      return <RouteSuspenseFallback />;
    }
    if (modulesQuery.data && !modulesQuery.data.allowModuleToggle) {
      if (API_MODE === "http" && tenantSlug) {
        return (
          <TenantAccessDenied
            tenantSlug={tenantSlug}
            officeSlug={officeSlug}
            reason="not-entitled"
          />
        );
      }
      return <AccessDenied reason="not-entitled" />;
    }
  }

  return <>{children}</>;
}
