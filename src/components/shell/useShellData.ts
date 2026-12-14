"use client";

import { useMemo } from "react";
import { API_MODE, useAccountTenants, useMe, useTenantAccessContext } from "@/api";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { DataStore } from "@/lib/data-store";
import { EMPTY_DATA } from "@/lib/store-defaults";
import type { RouteResolution, RouteTarget } from "@/lib/route-resolver";
import type { QrewRepository } from "@/lib/repository";
import type { ShellIdentity } from "@/lib/workspace-config";
import {
  buildHttpShellData,
  resolveHttpShellSession,
  shouldFallbackToUniversalMe,
} from "./http-shell-data";
import { useHttpRouteOutcome, useRouteResolution } from "./useRouteResolution";

export type ShellState =
  | { status: "loading" }
  | { status: "error"; error: unknown; retry: () => void }
  | { status: "ready"; resolution: RouteResolution };

export interface ShellData {
  /** What the shell reads: the browser's demo store in mock mode, API records in http mode. */
  store: DataStore;
  version: number;
  /** The signed-in user from the session. `null` in mock mode (personas come from the store). */
  identity: ShellIdentity | null;
  state: ShellState;
}

const memoryRepo: QrewRepository = {
  loadSync: () => EMPTY_DATA,
  saveSync: () => {},
  resetSync: () => EMPTY_DATA,
  loadAsync: async () => EMPTY_DATA,
  saveAsync: async () => {},
};

let emptyShellStore: DataStore | null = null;
function getEmptyShellStore(): DataStore {
  emptyShellStore ??= new DataStore(memoryRepo, EMPTY_DATA);
  return emptyShellStore;
}

function useMockShellData(target: RouteTarget): ShellData {
  const { store, version } = useQrewStore();
  const resolution = useRouteResolution(target);
  return {
    store,
    version,
    identity: null,
    state: resolution ? { status: "ready", resolution } : { status: "loading" },
  };
}

/**
 * `http` mode: identity, organizations, offices and route slugs all come from `/api/v1`. The
 * browser's demo `DataStore` is never read.
 */
function useHttpShellData(target: RouteTarget): ShellData {
  const tenantSlug = target.tenantSlug ?? "";
  const hasTenantSlug = target.tenantSlug !== undefined;
  const tenantAccessContext = useTenantAccessContext(tenantSlug, { enabled: hasTenantSlug });
  const needsUniversalMe = shouldFallbackToUniversalMe(
    hasTenantSlug,
    hasTenantSlug ? tenantAccessContext : undefined
  );
  const me = useMe({ enabled: needsUniversalMe });
  const accountTenants = useAccountTenants({ enabled: !hasTenantSlug });
  const { outcome: routeOutcome, portal, offices } = useHttpRouteOutcome(target);

  const session = resolveHttpShellSession({
    hasTenantSlug,
    tenantAccessContext: hasTenantSlug ? tenantAccessContext : undefined,
    me,
    accountTenants: hasTenantSlug ? undefined : accountTenants,
  });

  const sessionIdentity = session.kind === "ready" ? session.identity : null;
  const sessionTenants = session.kind === "ready" ? session.accountTenants : null;
  const portalData = portal.data;
  const officesData = offices.data;

  const store = useMemo(() => {
    if (!sessionIdentity || !sessionTenants) return getEmptyShellStore();
    return new DataStore(
      memoryRepo,
      buildHttpShellData({
        me: sessionIdentity,
        accountTenants: sessionTenants,
        portal: portalData,
        offices: officesData,
      })
    );
  }, [sessionIdentity, sessionTenants, portalData, officesData]);

  const identity = useMemo<ShellIdentity | null>(
    () => (sessionIdentity ? { name: sessionIdentity.name, email: sessionIdentity.email } : null),
    [sessionIdentity]
  );

  let state: ShellState;
  if (session.kind === "not-found") {
    state = { status: "ready", resolution: { found: false, missing: "tenant" } };
  } else if (session.kind === "error") {
    state = {
      status: "error",
      error: session.error,
      retry: () => {
        if (session.source === "tenant") {
          void tenantAccessContext.refetch();
        } else {
          void me.refetch();
          if (!hasTenantSlug) void accountTenants.refetch();
        }
      },
    };
  } else if (session.kind === "unauthenticated" || routeOutcome.kind === "unauthenticated") {
    // apiFetch already redirects to sign-in on 401.
    state = { status: "loading" };
  } else if (session.kind === "loading" || routeOutcome.kind === "loading") {
    state = { status: "loading" };
  } else if (routeOutcome.kind === "error") {
    state = {
      status: "error",
      error: routeOutcome.error,
      retry: () => {
        void portal.refetch();
        void offices.refetch();
      },
    };
  } else {
    state = { status: "ready", resolution: routeOutcome.resolution };
  }

  return { store, version: 1, identity, state };
}

export const useShellData: (target: RouteTarget) => ShellData =
  API_MODE === "http" ? useHttpShellData : useMockShellData;
