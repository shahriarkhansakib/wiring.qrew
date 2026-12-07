"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQrewTheme } from "@/components/providers/QrewThemeProvider";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Button, QrewIcon } from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  getDomainBadge,
  getPanelUserInfo,
  isTenantContextWorkspace,
  type SidebarConfig,
  type WorkspaceRuntimeContext,
} from "@/lib/workspace-config";
import { TopbarNotifications } from "./TopbarNotifications";
import styles from "./Topbar.module.css";

export function Topbar({
  sidebarConfig,
  ctx,
  isProfile,
  profileTab,
  onOpenMobileMenu,
}: {
  sidebarConfig: SidebarConfig;
  ctx: WorkspaceRuntimeContext;
  isProfile: boolean;
  profileTab?: string;
  onOpenMobileMenu: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { store, panelOverrides } = useQrewStore();
  const { theme, governance, togglePersonalMode } = useQrewTheme();
  const { confirmDialog, showToast } = useUiFeedback();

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
  const domainBadge = getDomainBadge(ctx, { isProfile, profileTab });
  const recentLogs = notificationsOpen ? store.getAuditLogs().slice(0, 5) : [];
  const resolvedDark = theme.resolvedMode === "dark";
  const themeToggleLabel = resolvedDark ? "Switch to Light Mode" : "Switch to Dark Mode";
  const toggleTheme = () => {
    if (!governance.effectiveFeatures.allowModeSwitch) return;
    togglePersonalMode();
  };

  const handleLogout = () => {
    setOpenMenu(null);
    confirmDialog({
      title: "Log Out",
      message: "Are you sure you want to log out of your session?",
      confirmText: "Log Out",
      confirmClass: "btn-danger",
      onConfirm: () => {
        showToast("You have been logged out successfully.", "info");
        if (isTenantContextWorkspace(ctx.workspace)) {
          router.push(routes.tenantLanding(ctx.tenantSlug));
        } else {
          router.push(routes.landing());
        }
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
                {sidebarConfig.logoText || "Q"}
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
      </div>

      <div className={styles.topbarCenter} id="topbar-center">
        <div className={styles.topbarDomainBadge}>
          <span
            className={styles.topbarDomainDot}
            style={{ "--local-domain-dot-color": domainBadge.dotColor }}
          />
          <span id="topbar-domain-text">{domainBadge.text}</span>
        </div>
      </div>

      <div className={styles.topbarRight}>
        <div className={styles.topbarActions}>
          {ctx.workspace === "qrew-account" && !isProfile ? (
            <Link
              href={routes.profile("security", "qrew-account")}
              className={styles.topbarAccountSecurityBtn}
              title="Account & Security Settings"
            >
              <QrewIcon name="key" size={14} />
              <span>Account &amp; Security</span>
            </Link>
          ) : null}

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
        </div>

        <div className={styles.userProfileMenu} ref={profileMenuRef}>
          <Button
            variant="ghost"
            size="sm"
            className={`${styles.userProfileTrigger}${profileMenuOpen ? ` ${styles.active}` : ""}`}
            id="user-profile-trigger"
            aria-haspopup="true"
            aria-expanded={profileMenuOpen}
            onClick={() => {
              setOpenMenu((prev) =>
                prev?.kind === "profile" && prev.path === pathname
                  ? null
                  : { kind: "profile", path: pathname }
              );
            }}
          >
            <div
              className={`${styles.userAvatar}${user.photo ? ` ${styles.userAvatarPhoto}` : ""}`}
              id="topbar-user-avatar"
              style={{ "--local-user-avatar-bg": !user.photo ? user.avatarBg : undefined }}
            >
              {user.photo ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={user.photo} alt={user.name} className={styles.userAvatarImg} />
              ) : (
                user.avatar || user.name.charAt(0).toUpperCase()
              )}
            </div>
            <div className={styles.userMeta}>
              <span className={styles.userName} id="topbar-user-name">
                {user.name}
              </span>
              <span className={styles.userRoleTag} id="topbar-user-role">
                {user.role}
              </span>
            </div>
            <QrewIcon name="chevronDown" />
          </Button>

          <div
            className={`${styles.dropdownMenu}${profileMenuOpen ? ` ${styles.show}` : ""}`}
            id="user-dropdown-menu"
          >
            <div
              className={`${styles.dropdownHeader} ${styles.dropdownHeaderClickable}`}
              id="dropdown-header-btn"
              title="Click to edit profile"
              onClick={() => {
                setOpenMenu(null);
                router.push(
                  routes.profile(undefined, ctx.workspace, {
                    tenantId: ctx.tenantId,
                    officeId: ctx.officeId,
                    deptId: ctx.deptId,
                    userId: ctx.userId,
                  })
                );
              }}
            >
              <div className={styles.dropdownUserTitle} id="dropdown-user-title">
                {user.name}
              </div>
              <div className={styles.dropdownUserEmail} id="dropdown-user-email">
                {user.email}
              </div>
              <div className={styles.dropdownUserRole} id="dropdown-user-role">
                {user.role}
              </div>
            </div>

            <Button
              variant="ghost"
              size="sm"
              className={styles.dropdownItem}
              id="action-my-profile"
              onClick={() => {
                setOpenMenu(null);
                router.push(
                  routes.profile(undefined, ctx.workspace, {
                    tenantId: ctx.tenantId,
                    officeId: ctx.officeId,
                    deptId: ctx.deptId,
                    userId: ctx.userId,
                  })
                );
              }}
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
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              My Profile
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className={`${styles.dropdownItem} ${styles.danger}`}
              id="action-logout"
              onClick={handleLogout}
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
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" x2="9" y1="12" y2="12" />
              </svg>
              Logout
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
