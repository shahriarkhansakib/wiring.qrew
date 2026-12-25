"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { API_MODE, useClientHost } from "@/api";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, QrewIcon } from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  getDomainBadge,
  getPanelUserInfo,
  type SidebarConfig,
  type WorkspaceRuntimeContext,
} from "@/lib/workspace-config";
import { InterfaceSwitch } from "./InterfaceSwitch";
import { TopbarMockControls } from "./TopbarMockControls";
import { TopbarNotifications } from "./TopbarNotifications";
import { TopbarUserMenu } from "./TopbarUserMenu";
import { useShellSignOut } from "./useShellSignOut";
import styles from "./Topbar.module.css";

export function Topbar({
  sidebarConfig,
  ctx,
  isProfile,
  profileTab,
  mobileMenuOpen,
  onOpenMobileMenu,
}: {
  sidebarConfig: SidebarConfig;
  ctx: WorkspaceRuntimeContext;
  isProfile: boolean;
  profileTab?: string;
  mobileMenuOpen: boolean;
  onOpenMobileMenu: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { panelOverrides } = useQrewStore();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const { confirmDialog } = useUiFeedback();

  const [openMenu, setOpenMenu] = useState<{
    kind: "notifications" | "profile";
    path: string;
  } | null>(null);
  const notificationsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const notificationsPopoverRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const notificationsOpen = openMenu?.kind === "notifications" && openMenu.path === pathname;
  const profileMenuOpen = openMenu?.kind === "profile" && openMenu.path === pathname;

  useEffect(() => {
    const closeMenus = () => setOpenMenu(null);
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) {
        closeMenus();
        return;
      }
      const insideNotifications =
        Boolean(notificationsTriggerRef.current?.contains(target)) ||
        Boolean(notificationsPopoverRef.current?.contains(target));
      const insideProfile = Boolean(profileMenuRef.current?.contains(target));
      if (!insideNotifications && !insideProfile) {
        closeMenus();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMenus();
    };
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("click", handleDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const user = getPanelUserInfo(ctx.workspace, ctx, panelOverrides);
  // http mode has no demo chrome: no fake domain URL, no seed audit-log notifications, no
  // link to the marketing mock.
  const isHttp = API_MODE === "http";
  // A client address has no demo chrome either, and no way back to Qrew.
  const onClientHost = useClientHost().kind !== "qrew";
  const hideQrewChrome = onClientHost || isHttp;
  const domainBadge = hideQrewChrome ? null : getDomainBadge(ctx, { isProfile, profileTab });
  const recentLogs = !hideQrewChrome && notificationsOpen ? ctx.store.getAuditLogs().slice(0, 5) : [];
  const resolvedDark = theme.resolvedMode === "dark";
  const themeToggleLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const toggleTheme = () => {
    if (!governance.effectiveFeatures.allowModeSwitch) return;
    togglePersonalMode();
  };

  const { signOut } = useShellSignOut();

  const handleLogout = () => {
    setOpenMenu(null);
    confirmDialog({
      title: "Log Out",
      message: "Are you sure you want to log out of your session?",
      confirmText: "Log Out",
      confirmClass: "btn-danger",
      onConfirm: () => {
        signOut();
      },
    });
  };

  return (
    <header className={styles.topbar}>
      <div className={styles.topbarLeft}>
        <Button
          variant="ghost"
          size="md"
          iconOnly
          className={styles.mobileMenuBtn}
          id="mobile-menu-btn"
          aria-label="Open sidebar menu"
          aria-controls="sidebar"
          aria-expanded={mobileMenuOpen}
          onClick={(e) => {
            e.stopPropagation();
            onOpenMobileMenu();
          }}
        >
          <QrewIcon name="menu" />
        </Button>

        <div className={styles.topbarProfileBrand} id="topbar-profile-brand">
          <Link
            href={sidebarConfig.backHref}
            className={styles.topbarProfileBrandLink}
            title={`Return to ${sidebarConfig.brandName}`}
          >
            {sidebarConfig.logoImg ? (
              <div className={`${styles.topbarBrandLogo} ${styles.hasImg}`}>
                <Image
                  src={sidebarConfig.logoImg}
                  alt={sidebarConfig.brandName}
                  unoptimized={sidebarConfig.logoImg.startsWith("https:")}
                  width={28}
                  height={28}
                  className={styles.brandLogoImg}
                />
              </div>
            ) : (
              <div
                className={styles.topbarBrandLogo}
                style={{ "--local-topbar-logo-bg": sidebarConfig.logoBg }}
              >
                {sidebarConfig.logoText}
              </div>
            )}
            <div className={styles.topbarBrandInfo}>
              <span className={styles.topbarBrandName}>{sidebarConfig.brandName}</span>
              {sidebarConfig.brandBadge ? (
                <span className={styles.topbarBrandBadge}>{sidebarConfig.brandBadge}</span>
              ) : null}
            </div>
          </Link>
        </div>

        {hideQrewChrome ? null : (
        <Link
          href={routes.landing()}
          className={`${styles.topbarPlatformBtn}${isProfile ? ` ${styles.topbarPlatformBtnHidden}` : ""}`}
          id="topbar-landing-btn"
          title="Go to Qrew Landing Page"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          <span>Qrew Landing</span>
        </Link>
        )}
        {isProfile ? null : (
          <InterfaceSwitch workspace={ctx.workspace} tenantId={ctx.tenantId} />
        )}
      </div>

      <div className={styles.topbarCenter} id="topbar-center">
        {domainBadge ? (
          <div className={styles.topbarDomainBadge}>
            <span
              className={styles.topbarDomainDot}
              style={{ "--local-domain-dot-color": domainBadge.dotColor }}
            />
            <span id="topbar-domain-text">{domainBadge.text}</span>
          </div>
        ) : null}
      </div>

      <div className={styles.topbarRight}>
        <div className={styles.topbarActions}>
          {API_MODE === "mock" && !hideQrewChrome ? <TopbarMockControls /> : null}

          {governance.effectiveFeatures.allowModeSwitch ? (
            <Button
              variant="ghost"
              size="md"
              iconOnly
              className={styles.topbarThemeToggle}
              id="topbar-theme-toggle"
              title={themeToggleLabel}
              aria-label={themeToggleLabel}
              onClick={(e) => {
                e.stopPropagation();
                toggleTheme();
              }}
            >
              <span className={styles.themeToggleIconSun} aria-hidden="true">
                <QrewIcon name="sun" />
              </span>
              <span className={styles.themeToggleIconMoon} aria-hidden="true">
                <QrewIcon name="moon" />
              </span>
            </Button>
          ) : null}

          {hideQrewChrome ? null : (
            <>
          <Button
            ref={notificationsTriggerRef}
            variant="ghost"
            size="md"
            iconOnly
            className={styles.iconBtn}
            id="notifications-trigger"
            title="Recent Activity Notifications"
            aria-label="Notifications"
            aria-expanded={notificationsOpen}
            onClick={() => {
              setOpenMenu((prev) =>
                prev?.kind === "notifications" && prev.path === pathname
                  ? null
                  : { kind: "notifications", path: pathname }
              );
            }}
          >
            <QrewIcon name="bell" />
            <span className={styles.notificationBadge} />
          </Button>

          <TopbarNotifications
            popoverRef={notificationsPopoverRef}
            open={notificationsOpen}
            logs={recentLogs}
          />
            </>
          )}
        </div>

        <TopbarUserMenu
          menuRef={profileMenuRef}
          open={profileMenuOpen}
          user={user}
          onToggle={() => {
            setOpenMenu((prev) =>
              prev?.kind === "profile" && prev.path === pathname
                ? null
                : { kind: "profile", path: pathname }
            );
          }}
          onOpenProfile={
            onClientHost
              ? undefined
              : () => {
            setOpenMenu(null);
            router.push(
              routes.profile(undefined, ctx.workspace, {
                tenantId: ctx.tenantId,
                officeId: ctx.officeId,
                deptId: ctx.deptId,
                userId: ctx.userId,
              })
            );
          }
          }
          onLogout={handleLogout}
        />
      </div>
    </header>
  );
}
