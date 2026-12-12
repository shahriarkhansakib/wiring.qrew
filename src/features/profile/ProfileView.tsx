"use client";

import React, { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_MODE, isApiError, useMe, useProfile } from "@/api";
import {
  Alert,
  Button,
  EmptyState,
  PageHeader,
  QrewIcon,
  Separator,
  Skeleton,
  Stack,
} from "@/components/ui";
import { routes, type ProfileRouteContext } from "@/lib/routes";
import type { IconName, WorkspaceId } from "@/lib/types";
import { AppearanceTab } from "./components/AppearanceTab";
import { ProfileTabForm } from "./components/ProfileTabForm";
import { SecurityTab } from "./components/SecurityTab";
import {
  buildProfileApiContext,
  parseSessionContextJson,
  resolveProfileTab,
  resolveProfileWorkspace,
  type ProfileTabId,
} from "./profile-helpers";
import styles from "./ProfileView.module.css";

function subscribeNoop() {
  return () => {};
}

function getWorkspaceFromSession(): string {
  try {
    return window.sessionStorage.getItem("qrew_active_workspace") || "platform";
  } catch {
    return "platform";
  }
}

function getWorkspaceServer(): string {
  return "platform";
}

function getContextJsonFromSession(): string {
  try {
    return window.sessionStorage.getItem("qrew_active_context") || "{}";
  } catch {
    return "{}";
  }
}

function getContextJsonServer(): string {
  return "{}";
}

const PROFILE_TABS: ReadonlyArray<{ id: ProfileTabId; label: string; icon: IconName }> = [
  { id: "profile", label: "Profile", icon: "users" },
  { id: "appearance", label: "Appearance", icon: "layers" },
  { id: "security", label: "Security", icon: "shield" },
];

export function ProfileView({
  tabParam,
  wsParam,
  tenantIdParam,
  officeIdParam,
  deptIdParam,
  userIdParam,
}: {
  tabParam?: string | null;
  wsParam?: string | null;
  tenantIdParam?: string | null;
  officeIdParam?: string | null;
  deptIdParam?: string | null;
  userIdParam?: string | null;
}) {
  const router = useRouter();

  const sessionWs = useSyncExternalStore(
    subscribeNoop,
    getWorkspaceFromSession,
    getWorkspaceServer,
  );
  const sessionContextJson = useSyncExternalStore(
    subscribeNoop,
    getContextJsonFromSession,
    getContextJsonServer,
  );

  const sessionContext = useMemo<ProfileRouteContext>(
    () => parseSessionContextJson(sessionContextJson),
    [sessionContextJson],
  );

  const ws: WorkspaceId = resolveProfileWorkspace(wsParam, sessionWs);
  const currentTab = resolveProfileTab(tabParam);

  const apiContext = useMemo(
    () =>
      buildProfileApiContext({
        workspace: ws,
        tenantIdParam,
        officeIdParam,
        deptIdParam,
        userIdParam,
        sessionContext,
      }),
    [ws, tenantIdParam, officeIdParam, deptIdParam, userIdParam, sessionContext],
  );

  const routeCtx = useMemo<ProfileRouteContext>(
    () => ({
      tenantId: apiContext.tenantId,
      officeId: apiContext.officeId,
      deptId: apiContext.deptId,
      userId: apiContext.userId,
    }),
    [apiContext.tenantId, apiContext.officeId, apiContext.deptId, apiContext.userId],
  );

  const isHttpMode = API_MODE === "http";
  const profileQuery = useProfile(apiContext, { enabled: !isHttpMode });
  const meQuery = useMe();

  const activeQuery = isHttpMode ? meQuery : profileQuery;
  const meUser = meQuery.data?.user;
  const profile = isHttpMode
    ? meUser
      ? {
          id: meUser.id,
          name: meUser.name,
          email: meUser.email,
          phone: "",
          address: "",
          bio: "",
          role: "Qrew Account",
          operationalStatus: meUser.emailVerified ? "Verified" : "Unverified",
          avatar: meUser.name.charAt(0).toUpperCase(),
          avatarBg: "var(--accent-default)",
          photo: null,
          twoFactorEnabled: meUser.mfaEnabled,
          hasCustomOverrides: false,
          navigation: {
            workspace: ws,
            workspaceTitle: "Account Hub",
            backHref: routes.account("hub"),
            tenantId: null,
            tenantName: null,
            scopeId: "universal",
          },
          updatedAt: "",
        }
      : null
    : (profileQuery.data ?? null);

  const visibleTabs = isHttpMode
    ? PROFILE_TABS.filter((tab) => tab.id !== "appearance")
    : PROFILE_TABS;
  const effectiveTab = isHttpMode && currentTab === "appearance" ? "profile" : currentTab;

  const backHref = profile?.navigation.backHref ?? routes.platform("overview");
  const workspaceTitle = profile?.navigation.workspaceTitle ?? "Workspace";

  return (
    <Stack gap="6" className={styles.page}>
      <PageHeader
        title="Account Settings"
        description="Manage personal profile details, appearance preferences, and account security."
        actions={
          <Link href={backHref} className={styles.backLinkBtn} id="btn-back-to-ws">
            <QrewIcon name="chevronLeft" size={14} />
            <span>Back to {workspaceTitle}</span>
          </Link>
        }
      />

      {activeQuery.isPending ? (
        <div className={styles.layout} role="status" aria-live="polite" aria-busy="true">
          <span className="sr-only">Loading account settings…</span>
          <div className={styles.sidebar} aria-hidden="true">
            <Skeleton height="var(--space-12)" />
            <Skeleton height="var(--space-10)" />
            <Skeleton height="var(--space-10)" />
            <Skeleton height="var(--space-10)" />
          </div>
          <div className={styles.contentCard} aria-hidden="true">
            <div className={styles.cardHeader}>
              <Skeleton width="35%" height="var(--space-6)" />
            </div>
            <div className={styles.cardBody}>
              <Skeleton height="var(--space-16)" />
              <Skeleton variant="rect" height="calc(var(--space-16) * 3)" />
            </div>
          </div>
        </div>
      ) : activeQuery.isError && activeQuery.data === undefined ? (
        isApiError(activeQuery.error) && activeQuery.error.isForbidden ? (
          <Alert
            variant="warning"
            title="You don't have access to account settings"
            description={activeQuery.error.message}
          />
        ) : (
          <Alert
            variant="danger"
            title="Couldn't load account settings"
            description={activeQuery.error.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void activeQuery.refetch()}
                loading={activeQuery.isFetching}
              >
                Retry
              </Button>
            }
          />
        )
      ) : !profile ? (
        <EmptyState
          icon={<QrewIcon name="users" />}
          title="No profile found"
          description="No account profile was returned for this workspace context."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void activeQuery.refetch()}
              loading={activeQuery.isFetching}
            >
              Reload
            </Button>
          }
        />
      ) : (
        <div className={styles.layout}>
          <nav className={styles.sidebar} aria-label="Settings Sub Navigation">
            <div className={styles.userPillTop}>
              <div
                className={styles.avatarSm}
                style={{ "--local-avatar-bg": profile.avatarBg }}
              >
                {profile.photo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={profile.photo}
                    alt={profile.name}
                    className={styles.avatarSmImg}
                  />
                ) : (
                  profile.avatar || profile.name.charAt(0).toUpperCase()
                )}
              </div>
              <div className={styles.userMeta}>
                <div className={styles.userName}>{profile.name}</div>
                <div className={styles.userRole}>{profile.role}</div>
              </div>
            </div>

            <Separator className={styles.sidebarDivider} />

            {visibleTabs.map((tab) => {
              const isActive = effectiveTab === tab.id;
              return (
                <Button
                  key={tab.id}
                  variant="ghost"
                  className={`${styles.tabBtn}${isActive ? ` ${styles.tabBtnActive}` : ""}`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => router.push(routes.profile(tab.id, ws, routeCtx))}
                >
                  <span className={styles.tabIcon}>
                    <QrewIcon name={tab.icon} />
                  </span>
                  <span>{tab.label}</span>
                </Button>
              );
            })}
          </nav>

          <div className={styles.contentCard} id="settings-tab-content">
            {effectiveTab === "appearance" ? (
              <AppearanceTab apiContext={apiContext} />
            ) : effectiveTab === "security" ? (
              <SecurityTab profile={profile} apiContext={apiContext} />
            ) : (
              <ProfileTabForm
                key={`${profile.id}-${profile.updatedAt}`}
                profile={profile}
                apiContext={apiContext}
              />
            )}
          </div>
        </div>
      )}
    </Stack>
  );
}
