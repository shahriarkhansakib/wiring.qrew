"use client";

import React from "react";
import { useAccess } from "@/components/providers/AccessProvider";
import { AccessDenied } from "@/components/ui";
import type { AccessCheckResult } from "@/lib/access";
import {
  evaluateRoutePolicy,
  getRoutePolicy,
  type RoutePolicyScopeParams,
} from "@/lib/route-policies";
import type { WorkspaceId } from "@/lib/types";
import type { AccessSnapshotDto } from "@/contracts";
import { RouteSuspenseFallback } from "./RouteSuspenseFallback";

export interface RouteGuardProps extends RoutePolicyScopeParams {
  workspace: WorkspaceId;
  view: string;
  isProfile?: boolean;
  children: React.ReactNode;
}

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
  deptId,
  userId,
  officeMode,
  children,
}: RouteGuardProps) {
  const { snapshot, isLoading } = useAccess();

  if (isLoading && !snapshot) {
    return <RouteSuspenseFallback />;
  }

  const result = checkRouteGuardAccess(
    snapshot,
    workspace,
    view,
    { tenantId, officeId, deptId, userId, officeMode },
    isProfile
  );

  if (!result.allowed) {
    if (result.reason === "loading") {
      return <RouteSuspenseFallback />;
    }
    return <AccessDenied reason={result.reason} />;
  }

  return <>{children}</>;
}
