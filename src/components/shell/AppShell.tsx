"use client";

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { TermsProvider, useEffectiveLabels } from "@/components/providers/TermsProvider";
import { parseRouteFromPathname, type ProfileRouteContext } from "@/lib/routes";
import { RouteGuard } from "./RouteGuard";
import { RouteNotFound } from "./RouteNotFound";
import { AdminCustomerAccessDenied } from "./AdminCustomerAccessDenied";
import { ShellError } from "./ShellError";
import { RouteSuspenseFallback } from "./RouteSuspenseFallback";
import { useShellData } from "./useShellData";
import type { WorkspaceId } from "@/lib/types";
import {
  buildWorkspaceContext,
  getSidebarConfig,
  type WorkspaceRuntimeContext,
} from "@/lib/workspace-config";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { UnderConstructionBanner } from "./UnderConstructionBanner";
import styles from "./AppShell.module.css";

const ACTIVE_WORKSPACE_SESSION_KEY = "qrew_active_workspace";
const ACTIVE_CONTEXT_SESSION_KEY = "qrew_active_context";
const EMPTY_CONTEXT_JSON = "{}";

function subscribeNoop() {
  return () => {};
}

function getSessionWorkspaceClient(): WorkspaceId {
  try {
    return (window.sessionStorage.getItem(ACTIVE_WORKSPACE_SESSION_KEY) as WorkspaceId | null) || "platform";
  } catch {
    return "platform";
  }
}

function getSessionWorkspaceServer(): WorkspaceId {
  return "platform";
}

function getSessionContextJsonClient(): string {
  try {
    return window.sessionStorage.getItem(ACTIVE_CONTEXT_SESSION_KEY) || EMPTY_CONTEXT_JSON;
  } catch {
    return EMPTY_CONTEXT_JSON;
  }
}

function getSessionContextJsonServer(): string {
  return EMPTY_CONTEXT_JSON;
}

interface ShellContextValue {
  studioMode: boolean;
  setStudioMode: (enabled: boolean) => void;
}

const ShellContext = createContext<ShellContextValue>({
  studioMode: false,
  setStudioMode: () => {},
});

export function useAppShell() {
  return useContext(ShellContext);
}

interface ProfileQueryState extends ProfileRouteContext {
  ws: string | null;
  tab: string | null;
}

function ProfileQueryReader({
  onQuery,
}: {
  onQuery: (query: ProfileQueryState) => void;
}) {
  const searchParams = useSearchParams();
  const ws = searchParams.get("ws") || searchParams.get("workspace") || searchParams.get("from");
  const tab = searchParams.get("tab");
  const tenantId = searchParams.get("tenantId") || undefined;
  const officeId = searchParams.get("officeId") || undefined;
  const deptId = searchParams.get("deptId") || undefined;
  const userId = searchParams.get("userId") || searchParams.get("memberId") || undefined;

  useEffect(() => {
    onQuery({ ws, tab, tenantId, officeId, deptId, userId });
  }, [ws, tab, tenantId, officeId, deptId, userId, onQuery]);

  return null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { setShellFlags } = useShellLayout();

  const [mobileOpenedPath, setMobileOpenedPath] = useState<string | null>(null);
  const [studioMode, setStudioMode] = useState(false);
  const [profileQuery, setProfileQuery] = useState<ProfileQueryState>({
    ws: null,
    tab: null,
  });

  const mobileOpen = mobileOpenedPath === pathname;

  const fallbackWs = useSyncExternalStore(
    subscribeNoop,
    getSessionWorkspaceClient,
    getSessionWorkspaceServer
  );

  const fallbackContextJson = useSyncExternalStore(
    subscribeNoop,
    getSessionContextJsonClient,
    getSessionContextJsonServer
  );

  const fallbackContext = useMemo<ProfileRouteContext>(() => {
    try {
      return JSON.parse(fallbackContextJson) as ProfileRouteContext;
    } catch {
      return {};
    }
  }, [fallbackContextJson]);

  const syntheticParams = useMemo(() => {
    if (
      !profileQuery.ws &&
      !profileQuery.tab &&
      !profileQuery.tenantId &&
      !profileQuery.officeId &&
      !profileQuery.deptId &&
      !profileQuery.userId
    ) {
      return null;
    }
    const sp = new URLSearchParams();
    if (profileQuery.ws) sp.set("ws", profileQuery.ws);
    if (profileQuery.tab) sp.set("tab", profileQuery.tab);
    if (profileQuery.tenantId) sp.set("tenantId", profileQuery.tenantId);
    if (profileQuery.officeId) sp.set("officeId", profileQuery.officeId);
    if (profileQuery.deptId) sp.set("deptId", profileQuery.deptId);
    if (profileQuery.userId) sp.set("userId", profileQuery.userId);
    return sp;
  }, [profileQuery]);

  const parsed = useMemo(
    () => parseRouteFromPathname(pathname, syntheticParams, fallbackWs),
    [pathname, syntheticParams, fallbackWs]
  );

  // The route boundary: slugs and ids from the URL become record ids. /profile has no
  // record in its path; its query and session ids are only context.
  const { store, version, identity, state } = useShellData(parsed.isProfile ? {} : parsed, {
    workspace: parsed.workspace,
    isProfile: parsed.isProfile,
  });
  const router = useRouter();
  const redirectTo = state.status === "redirect" ? state.to : null;
  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);
  const resolution = state.status === "ready" ? state.resolution : null;
  const routeIds = resolution?.found ? resolution.ids : null;
  const routeResolved = routeIds !== null;

  const baseCtx = useMemo(
    () => ({
      ...buildWorkspaceContext(
        store,
        parsed.workspace,
        parsed.view,
        {
          tenantId: parsed.isProfile
            ? parsed.tenantId ?? fallbackContext.tenantId
            : routeIds?.tenantId,
          officeId: parsed.isProfile
            ? parsed.officeId ?? fallbackContext.officeId
            : routeIds?.officeId,
          deptId: parsed.deptId ?? (parsed.isProfile ? fallbackContext.deptId : undefined),
          userId: parsed.userId ?? (parsed.isProfile ? fallbackContext.userId : undefined),
        },
        { identity }
      ),
      version,
    }),
    [store, version, identity, parsed, fallbackContext, routeIds?.tenantId, routeIds?.officeId]
  );

  useEffect(() => {
    setShellFlags({
      workspace: parsed.workspace,
      isLandingMode: false,
      isProfileMode: parsed.isProfile,
    });
    if (
      routeResolved &&
      parsed.workspace &&
      parsed.workspace !== "landing" &&
      parsed.workspace !== "tenant-landing" &&
      !parsed.isProfile
    ) {
      try {
        window.sessionStorage.setItem(ACTIVE_WORKSPACE_SESSION_KEY, parsed.workspace);
        window.sessionStorage.setItem(
          ACTIVE_CONTEXT_SESSION_KEY,
          JSON.stringify({
            tenantId: baseCtx.tenantId,
            officeId: baseCtx.officeId,
            deptId: baseCtx.deptId,
            userId: baseCtx.userId,
          })
        );
      } catch {}
    }
  }, [
    parsed.workspace,
    parsed.isProfile,
    baseCtx.tenantId,
    baseCtx.officeId,
    baseCtx.deptId,
    baseCtx.userId,
    setShellFlags,
    routeResolved,
  ]);

  const handleProfileQuery = useCallback(
    (next: ProfileQueryState) => {
      setProfileQuery((prev) =>
        prev.ws === next.ws &&
        prev.tab === next.tab &&
        prev.tenantId === next.tenantId &&
        prev.officeId === next.officeId &&
        prev.deptId === next.deptId &&
        prev.userId === next.userId
          ? prev
          : next
      );
    },
    []
  );

  const shellCtxValue = useMemo(
    () => ({ studioMode, setStudioMode }),
    [studioMode]
  );

  const closeMobile = useCallback(() => setMobileOpenedPath(null), []);
  const toggleMobile = useCallback(
    () => setMobileOpenedPath((prev) => (prev === pathname ? null : pathname)),
    [pathname]
  );

  // No shell around these: its sidebar would show some other organization.
  if (state.status === "error") return <ShellError error={state.error} onRetry={state.retry} />;
  if (state.status === "admin-denied") return <AdminCustomerAccessDenied />;
  if (state.status === "redirect") return <RouteSuspenseFallback />;
  if (!resolution) return <RouteSuspenseFallback />;
  if (!resolution.found) return <RouteNotFound missing={resolution.missing} />;

  const guardOfficeId = routeIds?.officeId ?? baseCtx.officeId;
  const guardTenantId = routeIds?.tenantId ?? baseCtx.tenantId;

  return (
    <TermsProvider
      workspace={parsed.workspace}
      tenantId={guardTenantId}
      officeId={guardOfficeId}
    >
      <AppShellFrame
        baseCtx={baseCtx}
        parsed={parsed}
        guardTenantId={guardTenantId}
        guardOfficeId={guardOfficeId}
        officeMode={guardOfficeId ? store.getOfficeWorkspaceConfig(guardOfficeId).mode : undefined}
        shellCtxValue={shellCtxValue}
        handleProfileQuery={handleProfileQuery}
        mobileOpen={mobileOpen}
        closeMobile={closeMobile}
        toggleMobile={toggleMobile}
        studioMode={studioMode}
      >
        {children}
      </AppShellFrame>
    </TermsProvider>
  );
}

function AppShellFrame({
  baseCtx,
  parsed,
  guardTenantId,
  guardOfficeId,
  officeMode,
  shellCtxValue,
  handleProfileQuery,
  mobileOpen,
  closeMobile,
  toggleMobile,
  studioMode,
  children,
}: {
  baseCtx: WorkspaceRuntimeContext;
  parsed: ReturnType<typeof parseRouteFromPathname>;
  guardTenantId: string;
  guardOfficeId: string;
  officeMode: ReturnType<WorkspaceRuntimeContext["store"]["getOfficeWorkspaceConfig"]>["mode"] | undefined;
  shellCtxValue: ShellContextValue;
  handleProfileQuery: (next: ProfileQueryState) => void;
  mobileOpen: boolean;
  closeMobile: () => void;
  toggleMobile: () => void;
  studioMode: boolean;
  children: React.ReactNode;
}) {
  const { dictionary, moduleLabels, effectiveLabelsDto } = useEffectiveLabels();
  const ctx = useMemo(
    () => ({
      ...baseCtx,
      termsDict: dictionary,
      moduleLabels,
      effectiveLabels: effectiveLabelsDto,
    }),
    [baseCtx, dictionary, moduleLabels, effectiveLabelsDto]
  );
  const sidebarConfig = useMemo(() => getSidebarConfig(ctx), [ctx]);

  return (
    <RouteGuard
      workspace={parsed.workspace}
      view={parsed.view}
      isProfile={parsed.isProfile}
      tenantId={guardTenantId}
      officeId={guardOfficeId}
      tenantSlug={parsed.tenantSlug ?? ctx.tenantSlug}
      officeSlug={parsed.officeSlug ?? ctx.officeSlug}
      officeMode={officeMode}
      deptId={parsed.deptId ?? ctx.deptId}
      userId={parsed.userId ?? ctx.userId}
    >
      <ShellContext.Provider value={shellCtxValue}>
        <Suspense fallback={null}>
          <ProfileQueryReader onQuery={handleProfileQuery} />
        </Suspense>
        <div className={styles.appShell}>
          <Sidebar
            config={sidebarConfig}
            ctx={ctx}
            mobileOpen={mobileOpen}
            onCloseMobile={closeMobile}
          />

          <div
            className={`${styles.sidebarBackdrop}${mobileOpen ? ` ${styles.sidebarBackdropActive}` : ""}`}
            id="sidebar-backdrop"
            aria-hidden="true"
            onClick={closeMobile}
          />

          <div className={styles.mainWrapper}>
            <Topbar
              sidebarConfig={sidebarConfig}
              ctx={ctx}
              isProfile={parsed.isProfile}
              profileTab={parsed.profileTab}
              onOpenMobileMenu={toggleMobile}
            />

            <main
              className={`${styles.contentArea}${studioMode ? ` ${styles.contentAreaStudio}` : ""}`}
              id="main-content"
              role="main"
            >
              <UnderConstructionBanner
                workspace={parsed.workspace}
                view={parsed.view}
                isProfile={parsed.isProfile}
              />
              {children}
            </main>
          </div>
        </div>
      </ShellContext.Provider>
    </RouteGuard>
  );
}
