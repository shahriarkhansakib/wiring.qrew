"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { queryKeys, setOnForbidden, useAccessSnapshot } from "@/api";
import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type AccessCheckResult, type CanOptions } from "@/lib/access";

export interface AccessContextValue {
  snapshot: AccessSnapshotDto | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  can: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) => AccessCheckResult;
  refresh: () => Promise<void>;
}

const FAIL_CLOSED_CONTEXT: AccessContextValue = {
  snapshot: null,
  isLoading: true,
  isFetching: false,
  error: null,
  can: () => ({ allowed: false, reason: "loading" }),
  refresh: async () => {},
};

const AccessContext = createContext<AccessContextValue>(FAIL_CLOSED_CONTEXT);

/**
 * Subscribes to `apiFetch` 403 responses and invalidates the access snapshot query,
 * skipping `/me/access` itself to prevent an infinite refetch loop.
 */
export function bindAccessRefreshOnForbidden(queryClient: QueryClient): () => void {
  return setOnForbidden((_error, { path }) => {
    if (path === "/me/access") return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.account.access() });
  });
}

/**
 * Fetches and caches `GET /api/v1/me/access`, provides fail-closed `can()` evaluation,
 * and refreshes the access snapshot whenever any API call returns `403 FORBIDDEN`.
 */
export function AccessProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading, isFetching, error } = useAccessSnapshot();
  const snapshot = data ?? null;

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.account.access() });
  }, [queryClient]);

  useEffect(() => bindAccessRefreshOnForbidden(queryClient), [queryClient]);

  const checkCan = useCallback(
    (permission: PermissionKey, scope: AccessScope, options?: CanOptions) =>
      evaluateCan(snapshot, permission, scope, Date.now(), options),
    [snapshot]
  );

  const value = useMemo<AccessContextValue>(
    () => ({
      snapshot,
      isLoading,
      isFetching,
      error: error instanceof Error ? error : null,
      can: checkCan,
      refresh,
    }),
    [snapshot, isLoading, isFetching, error, checkCan, refresh]
  );

  return <AccessContext.Provider value={value}>{children}</AccessContext.Provider>;
}

/** Reads the current `AccessContextValue` (fails closed when rendered outside `AccessProvider`). */
export function useAccess(): AccessContextValue {
  return useContext(AccessContext);
}

/** Evaluates a single fail-closed permission check against the active `AccessSnapshot`. */
export function useCan(
  permission: PermissionKey,
  scope: AccessScope,
  options?: CanOptions
): AccessCheckResult {
  const { can } = useAccess();
  return can(permission, scope, options);
}

export interface CanProps {
  permission: PermissionKey;
  scope: AccessScope;
  requiredFeature?: string | null;
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}

/** Conditionally renders `children` only when `useCan` allows the requested permission and scope. */
export function Can({
  permission,
  scope,
  requiredFeature,
  fallback = null,
  children,
}: CanProps) {
  const result = useCan(
    permission,
    scope,
    requiredFeature !== undefined ? { requiredFeature } : undefined
  );
  return result.allowed ? <>{children}</> : <>{fallback}</>;
}
