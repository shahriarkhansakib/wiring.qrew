"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  withClientTenantSlug,
} from "@/api";
import type { AccessScope, AccessSnapshotDto, PermissionKey } from "@/contracts";
import {
  can as evaluateCan,
  getAccessSnapshotRemainingMs,
  getAccessSnapshotTtlMs,
  type AccessCheckResult,
  type CanOptions,
} from "@/lib/access";
import {
  extractTenantSlugFromPathname,
  isPublicAuthPath,
  isSigningOut,
  resolveSignInUrlForPath,
  setSigningOut,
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

export interface RedirectOnUnauthorizedOptions {
  getActiveSource?: () => AccessSnapshotSource;
  hasHadSession?: () => boolean;
  isSigningOut?: () => boolean;
  onRedirect?: () => void;
}

/**
 * Subscribes to `apiFetch` / `authFetch` 401 responses and redirects to the right
 * sign-in page with `?next=` preserved, skipping public/auth routes, active sign-outs,
 * and 401s from a snapshot endpoint that does not apply to the active session.
 * Only attaches `reason=session_expired` when the tab previously held an active session.
 */
export function bindRedirectOnUnauthorized(
  getCurrentPath: () => string,
  navigate: (url: string) => void,
  options?: RedirectOnUnauthorizedOptions
): () => void {
  return setOnUnauthorized((_error, { path }) => {
    if ((options?.isSigningOut ?? isSigningOut)()) return;
    const currentPath = getCurrentPath();
    if (!currentPath || isPublicAuthPath(currentPath)) return;
    const active = options?.getActiveSource?.();
    if (active && shouldIgnoreUnauthorizedForSource(path, active)) return;
    const tenantMemberSlug =
      active?.kind === "tenant-member"
        ? active.tenantSlug
        : extractTenantAccessSnapshotSlug(path);
    const hadSession = options?.hasHadSession ? options.hasHadSession() : false;
    options?.onRedirect?.();
    withClientTenantSlug(currentPath, tenantMemberSlug, (slug) =>
      navigate(
        resolveSignInUrlForPath(currentPath, {
          tenantMemberSlug: slug,
          reason: hadSession ? "session_expired" : undefined,
        })
      )
    );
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

  const hadSessionRef = useRef(false);

  const universalQuery = useAccessSnapshot({ enabled: source.kind === "universal" });
  const tenantQuery = useTenantAccessSnapshot(
    source.kind === "tenant-member" ? source.tenantSlug : "",
    { enabled: source.kind === "tenant-member" }
  );

  let rawSnapshot: AccessSnapshotDto | null = null;
  let rawIsLoading = false;
  let rawIsFetching = false;
  let rawError: Error | null = null;
  let rawDataUpdatedAt = 0;

  if (source.kind === "pending") {
    rawIsLoading = true;
    rawIsFetching = true;
  } else if (source.kind === "tenant-member") {
    rawSnapshot = tenantQuery.data ?? null;
    rawIsLoading = tenantQuery.isLoading;
    rawIsFetching = tenantQuery.isFetching;
    rawError = tenantQuery.error instanceof Error ? tenantQuery.error : null;
    rawDataUpdatedAt = tenantQuery.dataUpdatedAt;
  } else if (source.kind === "universal") {
    rawSnapshot = universalQuery.data ?? null;
    rawIsLoading = universalQuery.isLoading;
    rawIsFetching = universalQuery.isFetching;
    rawError = universalQuery.error instanceof Error ? universalQuery.error : null;
    rawDataUpdatedAt = universalQuery.dataUpdatedAt;
  } else if (shouldProbeTenantContext && tenantAccessContext.error instanceof Error) {
    rawError = tenantAccessContext.error;
  }

  const [expiredForUpdatedAt, setExpiredForUpdatedAt] = useState<number | null>(null);

  const ttlMs = rawSnapshot ? getAccessSnapshotTtlMs(rawSnapshot) : null;
  const hasInvalidLifetime = rawSnapshot !== null && (ttlMs === null || ttlMs <= 0);
  const snapshotExpired =
    rawSnapshot !== null &&
    (hasInvalidLifetime || (rawDataUpdatedAt > 0 && expiredForUpdatedAt === rawDataUpdatedAt));
  const isExpiredRefreshing = snapshotExpired && !rawError;

  const normalizedSnapshot = useMemo<AccessSnapshotDto | null>(() => {
    if (!rawSnapshot) return null;
    if (ttlMs === null || ttlMs <= 0 || rawDataUpdatedAt <= 0) return rawSnapshot;
    const isMarkedExpired = expiredForUpdatedAt === rawDataUpdatedAt;
    return {
      ...rawSnapshot,
      issuedAt: new Date(rawDataUpdatedAt).toISOString(),
      expiresAt: new Date(isMarkedExpired ? rawDataUpdatedAt : rawDataUpdatedAt + ttlMs).toISOString(),
    };
  }, [rawSnapshot, ttlMs, rawDataUpdatedAt, expiredForUpdatedAt]);

  const snapshot = isExpiredRefreshing ? null : normalizedSnapshot;
  const isLoading = rawIsLoading || isExpiredRefreshing;
  const isFetching = rawIsFetching || isExpiredRefreshing;
  const error = rawError;

  useEffect(() => {
    if (rawSnapshot !== null) {
      hadSessionRef.current = true;
    }
  }, [rawSnapshot]);

  useEffect(() => {
    if (isPublicAuthPath(pathname)) {
      hadSessionRef.current = false;
      setSigningOut(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!rawSnapshot || rawDataUpdatedAt <= 0) return;

    const scheduleCheck = () => {
      const remainingMs = getAccessSnapshotRemainingMs(rawSnapshot, rawDataUpdatedAt, Date.now());
      const delayMs = Math.min(Math.max(0, remainingMs), 24 * 60 * 60 * 1000);
      return window.setTimeout(() => {
        if (getAccessSnapshotRemainingMs(rawSnapshot, rawDataUpdatedAt, Date.now()) <= 0) {
          setExpiredForUpdatedAt(rawDataUpdatedAt);
        }
      }, delayMs);
    };

    let timerId = scheduleCheck();

    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (getAccessSnapshotRemainingMs(rawSnapshot, rawDataUpdatedAt, Date.now()) <= 0) {
        setExpiredForUpdatedAt(rawDataUpdatedAt);
      } else {
        window.clearTimeout(timerId);
        timerId = scheduleCheck();
      }
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [rawSnapshot, rawDataUpdatedAt]);

  const autoRefetchKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!snapshotExpired || rawError || rawIsFetching) return;
    if (source.kind !== "universal" && source.kind !== "tenant-member") return;
    const key = `${source.kind}:${source.kind === "tenant-member" ? source.tenantSlug : ""}:${rawDataUpdatedAt}`;
    if (autoRefetchKeyRef.current === key) return;
    autoRefetchKeyRef.current = key;
    if (source.kind === "tenant-member") {
      void tenantQuery.refetch();
    } else {
      void universalQuery.refetch();
    }
  }, [snapshotExpired, rawError, rawIsFetching, source, rawDataUpdatedAt, tenantQuery, universalQuery]);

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
        {
          getActiveSource: () => activeSourceRef.current,
          hasHadSession: () => hadSessionRef.current,
          isSigningOut,
          onRedirect: () => {
            hadSessionRef.current = false;
          },
        }
      ),
    [router]
  );

  const checkCan = useCallback(
    (permission: PermissionKey, scope: AccessScope, options?: CanOptions): AccessCheckResult => {
      if (snapshotExpired && error) {
        return { allowed: false, reason: "expired" };
      }
      if (!snapshot) {
        return { allowed: false, reason: "loading" };
      }
      return evaluateCan(snapshot, permission, scope, Date.parse(snapshot.issuedAt), options);
    },
    [snapshot, snapshotExpired, error]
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
