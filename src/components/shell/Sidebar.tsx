"use client";

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, QrewIcon, Select } from "@/components/ui";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { routes } from "@/lib/routes";
import type { SidebarConfig, WorkspaceRuntimeContext } from "@/lib/workspace-config";

const SIDEBAR_COLLAPSED_KEY = "qrew_sidebar_collapsed";
const SIDEBAR_WIDTH_KEY = "qrew_sidebar_width";

class SidebarCollapsedController {
  private listeners = new Set<() => void>();
  private collapsed = false;
  private hydrated = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getServerSnapshot = () => false;

  getSnapshot = () => {
    if (typeof window !== "undefined" && !this.hydrated) {
      this.hydrated = true;
      try {
        this.collapsed = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
      } catch {
        this.collapsed = false;
      }
    }
    return this.collapsed;
  };

  setCollapsed = (next: boolean | ((prev: boolean) => boolean)) => {
    const prev = this.getSnapshot();
    const resolved = typeof next === "function" ? next(prev) : next;
    if (resolved === prev) return;
    this.collapsed = resolved;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(resolved));
      } catch {}
      if (resolved) {
        document.documentElement.setAttribute("data-sidebar-collapsed", "true");
      } else {
        document.documentElement.removeAttribute("data-sidebar-collapsed");
      }
    }
    this.listeners.forEach((l) => l());
  };
}

const sidebarCollapsedController = new SidebarCollapsedController();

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
  const router = useRouter();
  const { store } = useQrewStore();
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

  const clearCollapsedTooltip = useCallback(() => {
    setCollapsedTooltip(null);
  }, []);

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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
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
      resizer.classList.add("resizing");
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
      resizer.classList.remove("resizing");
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
      router.push(routes.office(tenantSlug, targetOffice.slug, ctx.view || "dashboard"));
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
        confirmClass: "btn-blue",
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
        title: "Switch to Tenant Super Admin",
        message: "Are you sure you want to switch to Tenant Super Admin?",
        confirmText: "Continue",
        confirmClass: "btn-purple",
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
        title: "Switch to Office Admin",
        message: "Are you sure you want to switch to Office Admin?",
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

  const toggleLabel = isCollapsedRail ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)";
  const activePickerOption =
    config.picker?.options.find((opt) => opt.value === config.picker?.value)?.label ||
    config.picker?.emptyLabel ||
    "Switch context";
  const pickerTooltip = config.picker
    ? config.picker.label
      ? `${config.picker.label}: ${activePickerOption}`
      : activePickerOption
    : "";
  const pickerIcon = ctx.workspace === "department" ? "layers" : "building";
  const identityInitials = config.identityCard
    ? config.identityCard.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join("") || "Q"
    : "";
  const identityTooltip = config.identityCard
    ? `${config.identityCard.name} — ${config.identityCard.eyebrow}`
    : "";

  return (
    <aside
      ref={sidebarRef}
      className={`sidebar${collapsed ? " collapsed" : ""}${mobileOpen ? " mobile-open" : ""}`}
      id="sidebar"
      onMouseLeave={clearCollapsedTooltip}
    >
      <div className="sidebar-header" id="sidebar-header">
        <div
          className="brand-wrapper"
          id="brand-wrapper"
          title={isCollapsedRail ? undefined : config.brandTitle}
          onClick={handleBrandClick}
          onMouseEnter={(e) => showCollapsedTooltip(e, "Expand sidebar (Ctrl+B)")}
          onMouseLeave={clearCollapsedTooltip}
          onFocus={(e) => showCollapsedTooltip(e, "Expand sidebar (Ctrl+B)")}
          onBlur={clearCollapsedTooltip}
        >
          <div
            className={`brand-logo${config.logoImg ? " has-img" : ""}`}
            id="sidebar-brand-logo"
            style={{ "--local-sidebar-logo-bg": !config.logoImg ? config.logoBg : undefined }}
          >
            {config.logoImg ? (
              <Image
                src={config.logoImg}
                alt={config.brandName}
                width={32}
                height={32}
                className="brand-logo-img"
                priority
              />
            ) : (
              config.logoText
            )}
          </div>
          <div className="brand-info" id="sidebar-brand-info">
            <span className="brand-name" id="sidebar-brand-name">
              {config.brandName}
            </span>
            <span className="brand-badge" id="sidebar-brand-badge">
              {config.brandBadge}
            </span>
          </div>
        </div>
        <Button
          variant="ghost"
          size="md"
          iconOnly
          className="sidebar-toggle-btn"
          id="sidebar-toggle-btn"
          title={isCollapsedRail ? undefined : toggleLabel}
          aria-label={toggleLabel}
          tabIndex={isCollapsedRail ? -1 : 0}
          onClick={(e) => {
            e.stopPropagation();
            toggleSidebar();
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
      <div
        className={`sidebar-context-picker${config.picker ? "" : " sidebar-context-picker--hidden"}`}
        id="sidebar-context-picker"
      >
        {config.picker ? (
          <>
            <div className="sidebar-context-expanded" aria-hidden={isCollapsedRail}>
              <span
                className={`sidebar-context-label${config.picker.label ? "" : " sidebar-context-label--hidden"}`}
                id="sidebar-context-label"
              >
                {config.picker.label}
              </span>
              <Select
                size="sm"
                className="sidebar-context-select"
                id="sidebar-context-select"
                aria-label="Switch organization or branch"
                tabIndex={isCollapsedRail ? -1 : 0}
                value={config.picker.value}
                onChange={handlePickerChange}
                options={
                  config.picker.options.length > 0
                    ? config.picker.options.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))
                    : [
                        {
                          value: "",
                          label: config.picker.emptyLabel || "No items available",
                          disabled: true,
                        },
                      ]
                }
              />
            </div>
            <Button
              variant="ghost"
              size="md"
              iconOnly
              className="sidebar-context-indicator"
              aria-label={`${pickerTooltip} — Expand sidebar to switch`}
              tabIndex={isCollapsedRail ? 0 : -1}
              onClick={(e) => {
                e.stopPropagation();
                toggleSidebar();
              }}
              onMouseEnter={(e) => showCollapsedTooltip(e, pickerTooltip)}
              onMouseLeave={clearCollapsedTooltip}
              onFocus={(e) => showCollapsedTooltip(e, pickerTooltip)}
              onBlur={clearCollapsedTooltip}
            >
              <QrewIcon name={pickerIcon} />
            </Button>
          </>
        ) : null}
      </div>

      {/* Platform Identity Card (Qrew Account Hub) */}
      {config.identityCard ? (
        <div className="sidebar-identity-card">
          <div className="sidebar-identity-expanded" aria-hidden={isCollapsedRail}>
            <span className="sidebar-identity-eyebrow">{config.identityCard.eyebrow}</span>
            <strong className="sidebar-identity-name">{config.identityCard.name}</strong>
            <p className="sidebar-identity-desc">{config.identityCard.description}</p>
          </div>
          <Button
            variant="ghost"
            size="md"
            iconOnly
            className="sidebar-identity-indicator"
            aria-label={`${identityTooltip} — Expand sidebar`}
            tabIndex={isCollapsedRail ? 0 : -1}
            onClick={(e) => {
              e.stopPropagation();
              toggleSidebar();
            }}
            onMouseEnter={(e) => showCollapsedTooltip(e, identityTooltip)}
            onMouseLeave={clearCollapsedTooltip}
            onFocus={(e) => showCollapsedTooltip(e, identityTooltip)}
            onBlur={clearCollapsedTooltip}
          >
            <span className="sidebar-identity-initials">{identityInitials}</span>
          </Button>
        </div>
      ) : null}

      <nav className="sidebar-nav" id="sidebar-nav" onScroll={clearCollapsedTooltip}>
        <div className="nav-section">
          {config.items.map((item) => {
            const itemTooltip = item.badge !== undefined ? `${item.label} (${item.badge})` : item.label;
            return (
              <React.Fragment key={item.href}>
                {item.dividerBefore ? <div className="nav-divider" /> : null}
                <Link
                  href={item.href}
                  prefetch={true}
                  className={`nav-item${item.active ? " active" : ""}`}
                  title={isCollapsedRail ? undefined : item.label}
                  aria-label={item.label}
                  onClick={onCloseMobile}
                  onMouseEnter={(e) => showCollapsedTooltip(e, itemTooltip)}
                  onMouseLeave={clearCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, itemTooltip)}
                  onBlur={clearCollapsedTooltip}
                >
                  <span className="nav-icon">
                    <QrewIcon name={item.icon} />
                  </span>
                  <span className="nav-label">{item.label}</span>
                  {item.badge !== undefined ? (
                    <span className="nav-badge">{item.badge}</span>
                  ) : null}
                </Link>
              </React.Fragment>
            );
          })}
        </div>
      </nav>

      <div
        className={`sidebar-footer${config.userFooter ? " sidebar-footer--user" : ""}${config.footerAction || config.userFooter ? "" : " sidebar-footer--hidden"}`}
        id="sidebar-footer"
      >
        {config.userFooter ? (
          <div
            className="sidebar-user-footer"
            tabIndex={isCollapsedRail ? 0 : undefined}
            onMouseEnter={(e) =>
              showCollapsedTooltip(
                e,
                `${config.userFooter!.name} — ${config.userFooter!.subtitle}`
              )
            }
            onMouseLeave={clearCollapsedTooltip}
            onFocus={(e) =>
              showCollapsedTooltip(
                e,
                `${config.userFooter!.name} — ${config.userFooter!.subtitle}`
              )
            }
            onBlur={clearCollapsedTooltip}
          >
            <div className="sidebar-user-avatar" aria-hidden="true">
              {config.userFooter.initials}
            </div>
            <div className="sidebar-user-meta">
              <strong className="sidebar-user-name">{config.userFooter.name}</strong>
              <span className="sidebar-user-sub">{config.userFooter.subtitle}</span>
            </div>
          </div>
        ) : config.footerAction ? (
          <Link
            href={config.footerAction.href}
            prefetch={true}
            className="footer-action-link"
            title={isCollapsedRail ? undefined : config.footerAction.tooltip}
            onClick={handleFooterClick}
            onMouseEnter={(e) =>
              showCollapsedTooltip(
                e,
                config.footerAction!.tooltip || config.footerAction!.label
              )
            }
            onMouseLeave={clearCollapsedTooltip}
            onFocus={(e) =>
              showCollapsedTooltip(
                e,
                config.footerAction!.tooltip || config.footerAction!.label
              )
            }
            onBlur={clearCollapsedTooltip}
          >
            <span className="footer-action-icon">
              <QrewIcon name={config.footerAction.icon} />
            </span>
            <span className="footer-action-label">{config.footerAction.label}</span>
          </Link>
        ) : null}
      </div>

      {isCollapsedRail && collapsedTooltip && typeof document !== "undefined"
        ? createPortal(
            <div
              className="sidebar-collapsed-tooltip"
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
        className="sidebar-resizer"
        id="sidebar-resizer"
        title="Drag to resize sidebar (double-click to reset)"
      />
    </aside>
  );
}
