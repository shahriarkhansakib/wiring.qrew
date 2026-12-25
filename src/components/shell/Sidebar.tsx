"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useAccess } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { defaultOfficeView } from "@/lib/http-route-availability";
import { routes } from "@/lib/routes";
import type { SidebarConfig, WorkspaceRuntimeContext } from "@/lib/workspace-config";
import { filterSidebarConfig } from "./sidebar-authz";
import { sidebarCollapsedController } from "./sidebar-collapsed-store";
import { SidebarFooterSection, SidebarNavSection } from "./SidebarNavSection";
import { isSidebarDrawer } from "./useSidebarDrawer";
import { SidebarContextPicker, SidebarIdentityCard } from "./SidebarPanels";
import styles from "./Sidebar.module.css";
import { useTerms } from "@/lib/terms";

const SIDEBAR_WIDTH_KEY = "qrew_sidebar_width";

export function Sidebar({
  config,
  ctx,
  mobileOpen,
  onCloseMobile,
}: {
  config: SidebarConfig;
  ctx: WorkspaceRuntimeContext;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const terms = useTerms();
  const router = useRouter();
  const store = ctx.store;
  const { snapshot } = useAccess();
  const { confirmDialog } = useUiFeedback();
  const sidebarRef = useRef<HTMLElement | null>(null);
  const resizerRef = useRef<HTMLDivElement | null>(null);
  const [collapsedTooltip, setCollapsedTooltip] = useState<{ text: string; top: number } | null>(
    null
  );

  const collapsed = useSyncExternalStore(
    sidebarCollapsedController.subscribe,
    sidebarCollapsedController.getSnapshot,
    sidebarCollapsedController.getServerSnapshot
  );
  const isCollapsedRail = collapsed && !mobileOpen;

  const clearCollapsedTooltip = useCallback(() => setCollapsedTooltip(null), []);

  const showCollapsedTooltip = useCallback(
    (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, text: string) => {
      if (!isCollapsedRail || !text) return;
      const rect = e.currentTarget.getBoundingClientRect();
      setCollapsedTooltip({ text, top: Math.round(rect.top + rect.height / 2) });
    },
    [isCollapsedRail]
  );

  const toggleSidebar = useCallback(() => {
    setCollapsedTooltip(null);
    sidebarCollapsedController.setCollapsed((prev) => !prev);
  }, []);

  // Restore saved sidebar width and handle Ctrl+B / Cmd+B shortcut
  useEffect(() => {
    try {
      const savedWidth = parseInt(window.localStorage.getItem(SIDEBAR_WIDTH_KEY) || "", 10);
      if (savedWidth >= 180 && savedWidth <= 500) {
        document.documentElement.style.setProperty("--sidebar-width", `${savedWidth}px`);
      }
    } catch {}

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b" && !isSidebarDrawer()) {
        e.preventDefault();
        toggleSidebar();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [toggleSidebar]);

  // Sidebar drag resizer
  useEffect(() => {
    const resizer = resizerRef.current;
    if (!resizer) return;

    let isResizing = false;
    let startX = 0;
    let startWidth = 256;

    const onMouseDown = (e: MouseEvent) => {
      if (sidebarCollapsedController.getSnapshot()) return;
      isResizing = true;
      startX = e.clientX;
      startWidth = sidebarRef.current ? sidebarRef.current.getBoundingClientRect().width : 256;
      document.body.classList.add("is-resizing");
      resizer.classList.add(styles.resizing);
      e.preventDefault();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isResizing) return;
      let newWidth = startWidth + (e.clientX - startX);
      if (newWidth < 180) newWidth = 180;
      else if (newWidth > 500) newWidth = 500;
      document.documentElement.style.setProperty("--sidebar-width", `${newWidth}px`);
    };

    const onMouseUp = () => {
      if (!isResizing) return;
      isResizing = false;
      document.body.classList.remove("is-resizing");
      resizer.classList.remove(styles.resizing);
      const currentWidth = sidebarRef.current
        ? sidebarRef.current.getBoundingClientRect().width
        : 256;
      if (currentWidth >= 180 && currentWidth <= 500) {
        try {
          window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(currentWidth)));
        } catch {}
      }
    };

    const onDblClick = () => {
      document.documentElement.style.setProperty("--sidebar-width", "256px");
      try {
        window.localStorage.setItem(SIDEBAR_WIDTH_KEY, "256");
      } catch {}
    };

    resizer.addEventListener("mousedown", onMouseDown);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    resizer.addEventListener("dblclick", onDblClick);

    return () => {
      resizer.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
      resizer.removeEventListener("dblclick", onDblClick);
      document.body.classList.remove("is-resizing");
    };
  }, []);

  const handleBrandClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isCollapsedRail) {
      toggleSidebar();
      return;
    }
    onCloseMobile();
    router.push(config.brandHref);
  };

  const handlePickerChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (!val) return;
    onCloseMobile();

    if (ctx.workspace === "department") {
      router.push(routes.department(val, ctx.view || "overview"));
      return;
    }

    // The picker's values are office ids; the office config list spans tenants.
    const targetOffice = store.getOfficeById(val);
    if (!targetOffice?.tenant) return;
    const tenantSlug = targetOffice.tenant.slug;
    if (ctx.workspace === "office-config") {
      router.push(routes.officeConfig(tenantSlug, targetOffice.slug, ctx.view || "overview"));
    } else if (ctx.workspace === "office") {
      router.push(routes.office(tenantSlug, targetOffice.slug, ctx.view || defaultOfficeView()));
    } else if (ctx.workspace === "office-admin") {
      router.push(routes.officeAdmin(tenantSlug, targetOffice.slug, ctx.view || "overview"));
    }
  };

  const handleFooterClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const action = config.footerAction;
    if (!action) return;

    if (!action.confirmKind) {
      onCloseMobile();
      return;
    }

    e.preventDefault();
    e.stopPropagation();

    if (action.confirmKind === "super-admin") {
      confirmDialog({
        title: "Switch to Super Admin",
        message: "Are you sure you want to switch to Platform Super Admin?",
        confirmText: "Continue",
        confirmClass: "btn-primary",
        icon: "shield",
        iconColor: "var(--brand-blue)",
        showDoNotAskAgain: true,
        doNotAskAgainKey: "qrew_skip_confirm_switch_super_admin",
        onConfirm: () => {
          onCloseMobile();
          router.push(action.href);
        },
      });
    } else if (action.confirmKind === "tenant-super-admin") {
      confirmDialog({
        title: `Switch to ${terms.Tenant} Super Admin`,
        message: `Are you sure you want to switch to ${terms.Tenant} Super Admin?`,
        confirmText: "Continue",
        confirmClass: "btn-primary",
        icon: "shield",
        iconColor: "var(--brand-purple)",
        showDoNotAskAgain: true,
        doNotAskAgainKey: "qrew_skip_confirm_switch_tenant_super_admin",
        onConfirm: () => {
          onCloseMobile();
          router.push(action.href);
        },
      });
    } else if (action.confirmKind === "office-admin") {
      confirmDialog({
        title: `Switch to ${terms.Office} Admin`,
        message: `Are you sure you want to switch to ${terms.Office} Admin?`,
        confirmText: "Continue",
        confirmClass: "btn-primary",
        icon: "settings",
        iconColor: "var(--brand-teal)",
        showDoNotAskAgain: true,
        doNotAskAgainKey: "qrew_skip_confirm_switch_office_admin",
        onConfirm: () => {
          onCloseMobile();
          router.push(action.href);
        },
      });
    }
  };

  const toggleLabel = mobileOpen
    ? "Close menu"
    : isCollapsedRail 
      ? "Expand sidebar (Ctrl+B)"
      : "Collapse sidebar (Ctrl+B)";

  const {
    items: authorizedItems,
    footerAction: authorizedFooterAction,
    picker: authorizedPicker,
  } = useMemo(
    () => filterSidebarConfig(config, snapshot, ctx, store),
    [config, snapshot, ctx, store]
  );

  return (
    <aside
      ref={sidebarRef}
      className={`${styles.sidebar}${collapsed ? ` ${styles.collapsed}` : ""}${mobileOpen ? ` ${styles.mobileOpen}` : ""}`}
      id="sidebar"
      onMouseLeave={clearCollapsedTooltip}
    >
      <div className={styles.sidebarHeader} id="sidebar-header">
        <div
          className={styles.brandWrapper}
          id="brand-wrapper"
          title={isCollapsedRail ? undefined : config.brandTitle}
          onClick={handleBrandClick}
          onMouseEnter={(e) => showCollapsedTooltip(e, "Expand sidebar (Ctrl+B)")}
          onMouseLeave={clearCollapsedTooltip}
          onFocus={(e) => showCollapsedTooltip(e, "Expand sidebar (Ctrl+B)")}
          onBlur={clearCollapsedTooltip}
        >
          <div
            className={`${styles.brandLogo}${config.logoImg ? ` ${styles.hasImg}` : ""}`}
            id="sidebar-brand-logo"
            style={{ "--local-sidebar-logo-bg": !config.logoImg ? config.logoBg : undefined }}
          >
            {config.logoImg ? (
              <Image
                src={config.logoImg}
                alt={config.brandName}
                unoptimized={config.logoImg.startsWith("https:")}
                width={32}
                height={32}
                className={styles.brandLogoImg}
                priority
              />
            ) : (
              config.logoText
            )}
          </div>
          <div className={styles.brandInfo} id="sidebar-brand-info">
            <span className={styles.brandName} id="sidebar-brand-name">
              {config.brandName}
            </span>
            <span className={styles.brandBadge} id="sidebar-brand-badge">
              {config.brandBadge}
            </span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="md"
          iconOnly
          className={styles.sidebarToggleBtn}
          id="sidebar-toggle-btn"
          title={isCollapsedRail ? undefined : toggleLabel}
          aria-label={toggleLabel}
          tabIndex={isCollapsedRail ? -1 : 0}
          onClick={(e) => {
            e.stopPropagation();
            // In the drawer it only closes the menu; the saved desktop choice stays.
            if (mobileOpen) onCloseMobile();
            else toggleSidebar();
          }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
            <line x1="9" x2="9" y1="3" y2="21" />
            <path d="m14 9-3 3 3 3" />
          </svg>
        </Button>
      </div>

      {/* Context Selector (Tenant / Office / Department Switcher) */}
      <SidebarContextPicker
        picker={authorizedPicker}
        workspace={ctx.workspace}
        collapsed={collapsed}
        isCollapsedRail={isCollapsedRail}
        onChange={handlePickerChange}
        onExpand={toggleSidebar}
        onShowTooltip={showCollapsedTooltip}
        onClearTooltip={clearCollapsedTooltip}
      />

      {/* Platform Identity Card (Qrew Account Hub) */}
      {config.identityCard ? (
        <SidebarIdentityCard
          identityCard={config.identityCard}
          collapsed={collapsed}
          isCollapsedRail={isCollapsedRail}
          onExpand={toggleSidebar}
          onShowTooltip={showCollapsedTooltip}
          onClearTooltip={clearCollapsedTooltip}
        />
      ) : null}

      <SidebarNavSection
        items={authorizedItems}
        isCollapsedRail={isCollapsedRail}
        onCloseMobile={onCloseMobile}
        onShowTooltip={showCollapsedTooltip}
        onClearTooltip={clearCollapsedTooltip}
      />

      <SidebarFooterSection
        userFooter={config.userFooter}
        footerAction={authorizedFooterAction}
        isCollapsedRail={isCollapsedRail}
        onFooterClick={handleFooterClick}
        onShowTooltip={showCollapsedTooltip}
        onClearTooltip={clearCollapsedTooltip}
      />

      {isCollapsedRail && collapsedTooltip && typeof document !== "undefined"
        ? createPortal(
            <div
              className={styles.sidebarCollapsedTooltip}
              role="tooltip"
              style={{ "--local-tooltip-top": `${collapsedTooltip.top}px` }}
            >
              {collapsedTooltip.text}
            </div>,
            document.body
          )
        : null}

      <div
        ref={resizerRef}
        className={styles.sidebarResizer}
        id="sidebar-resizer"
        title="Drag to resize sidebar (double-click to reset)"
      />
    </aside>
  );
}
