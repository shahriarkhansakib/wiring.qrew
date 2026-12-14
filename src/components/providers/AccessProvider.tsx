"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  API_MODE,
  queryKeys,
  setOnForbidden,
  setOnUnauthorized,
  useAccessSnapshot,
  useTenantAccessContext,
  useTenantAccessSnapshot,
} from "@/api";
import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";
import { can as evaluateCan, type AccessCheckResult, type CanOptions } from "@/lib/access";
import {
  extractTenantSlugFromPathname,
  isPublicAuthPath,
  resolveSignInUrlForPath,
} from "@/lib/auth-redirect";
import {
  extractTenantAccessSnapshotSlug,
  isAccessSnapshotPath,
  resolveAccessSnapshotSource,
  shouldIgnoreUnauthorizedForSource,
  type AccessSnapshotSource,
} from "./access-source";

export interface AccessContextValue {
  snapshot: AccessSnapshotDto | null;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  /** Tenant slug for member sign-in redirect when a tenant-member session is active. */
  signInTenantSlug: string | null;
  can: (permission: PermissionKey, scope: AccessScope, options?: CanOptions) => AccessCheckResult;
  refresh: () => Promise<void>;
}

const FAIL_CLOSED_CONTEXT: AccessContextValue = {
  snapshot: null,
  isLoading: true,
  isFetching: false,
  error: null,
  signInTenantSlug: null,
  can: () => ({ allowed: false, reason: "loading" }),
  refresh: async () => {},
};

const AccessContext = createContext<AccessContextValue>(FAIL_CLOSED_CONTEXT);

/**
 * Subscribes to `apiFetch` 403 responses and invalidates the active access snapshot query,
 * skipping `/me/access` and `/t/{slug}/me/access` themselves to prevent an infinite refetch loop.
 */
export function bindAccessRefreshOnForbidden(
  queryClient: QueryClient,
  getActiveSource?: () => AccessSnapshotSource
): () => void {
  return setOnForbidden((_error, { path }) => {
    if (isAccessSnapshotPath(path)) return;
    const active = getActiveSource?.();
    const queryKey =
      active?.kind === "tenant-member"
        ? queryKeys.auth.tenantAccess(active.tenantSlug)
        : queryKeys.account.access();
    void queryClient.invalidateQueries({ queryKey });
  });
}

/**
 * Subscribes to `apiFetch` / `authFetch` 401 responses and redirects to the right
 * sign-in page with `?next=` preserved, skipping public/auth routes and 401s from
 * a snapshot endpoint that does not apply to the active session.
 */
export function bindRedirectOnUnauthorized(
  getCurrentPath: () => string,
  navigate: (url: string) => void,
  getActiveSource?: () => AccessSnapshotSource
): () => void {
  return setOnUnauthorized((_error, { path }) => {
    const currentPath = getCurrentPath();
    if (!currentPath || isPublicAuthPath(currentPath)) return;
    const active = getActiveSource?.();
    if (active && shouldIgnoreUnauthorizedForSource(path, active)) return;
    const tenantMemberSlug =
      active?.kind === "tenant-member"
        ? active.tenantSlug
        : extractTenantAccessSnapshotSlug(path);
    navigate(resolveSignInUrlForPath(currentPath, { tenantMemberSlug }));
  });
}

/**
 * Fetches and caches the active session's access snapshot (`/me/access` for universal accounts,
 * `/t/{slug}/me/access` for tenant-local members), provides fail-closed `can()` evaluation,
 * refreshes on `403 FORBIDDEN`, and redirects to the matching sign-in on `401 UNAUTHORIZED`.
 */
export function AccessProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const queryClient = useQueryClient();

  const routeTenantSlug = extractTenantSlugFromPathname(pathname);
  const shouldProbeTenantContext =
    API_MODE === "http" && routeTenantSlug !== null && !isPublicAuthPath(pathname);

  const tenantAccessContext = useTenantAccessContext(routeTenantSlug ?? "", {
    enabled: shouldProbeTenantContext,
  });

  const source = useMemo(
    () =>
      resolveAccessSnapshotSource({
        apiMode: API_MODE,
        pathname,
        tenantAccessContext,
      }),
    [pathname, tenantAccessContext]
  );

  const activeSourceRef = useRef<AccessSnapshotSource>(source);
  useEffect(() => {
    activeSourceRef.current = source;
  }, [source]);

  const universalQuery = useAccessSnapshot({ enabled: source.kind === "universal" });
  const tenantQuery = useTenantAccessSnapshot(
    source.kind === "tenant-member" ? source.tenantSlug : "",
    { enabled: source.kind === "tenant-member" }
  );

  let snapshot: AccessSnapshotDto | null = null;
  let isLoading = false;
  let isFetching = false;
  let error: Error | null = null;

  if (source.kind === "pending") {
    isLoading = true;
    isFetching = true;
  } else if (source.kind === "tenant-member") {
    snapshot = tenantQuery.data ?? null;
    isLoading = tenantQuery.isLoading;
    isFetching = tenantQuery.isFetching;
    error = tenantQuery.error instanceof Error ? tenantQuery.error : null;
  } else if (source.kind === "universal") {
    snapshot = universalQuery.data ?? null;
    isLoading = universalQuery.isLoading;
    isFetching = universalQuery.isFetching;
    error = universalQuery.error instanceof Error ? universalQuery.error : null;
  } else if (shouldProbeTenantContext && tenantAccessContext.error instanceof Error) {
    error = tenantAccessContext.error;
  }

  const signInTenantSlug = source.kind === "tenant-member" ? source.tenantSlug : null;

  const refresh = useCallback(async () => {
    if (source.kind === "tenant-member") {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.auth.tenantAccess(source.tenantSlug),
      });
      return;
    }
    if (source.kind === "universal") {
      await queryClient.invalidateQueries({ queryKey: queryKeys.account.access() });
    }
  }, [queryClient, source]);

  useEffect(
    () => bindAccessRefreshOnForbidden(queryClient, () => activeSourceRef.current),
    [queryClient]
  );
  useEffect(
    () =>
      bindRedirectOnUnauthorized(
        () =>
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : "",
        (url) => router.replace(url),
        () => activeSourceRef.current
      ),
    [router]
  );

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
      error,
      signInTenantSlug,
      can: checkCan,
      refresh,
    }),
    [snapshot, isLoading, isFetching, error, signInTenantSlug, checkCan, refresh]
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
  requiredModule?: string | null;
  fallback?: React.ReactNode;
  children?: React.ReactNode;
}

/** Conditionally renders `children` only when `useCan` allows the requested permission and scope. */
export function Can({
  permission,
  scope,
  requiredModule,
  fallback = null,
  children,
}: CanProps) {
  const result = useCan(
    permission,
    scope,
    requiredModule !== undefined ? { requiredModule } : undefined
  );
  return result.allowed ? <>{children}</> : <>{fallback}</>;
}
