"use client";

import React from "react";
import Link from "next/link";
import { QrewIcon } from "@/components/ui";
import type { SidebarConfig } from "@/lib/workspace-config";
import styles from "./Sidebar.module.css";

type TooltipHandler = (
  e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
  text: string
) => void;

export function SidebarNavSection({
  items,
  isCollapsedRail,
  onCloseMobile,
  onShowTooltip,
  onClearTooltip,
}: {
  items: SidebarConfig["items"];
  isCollapsedRail: boolean;
  onCloseMobile: () => void;
  onShowTooltip: TooltipHandler;
  onClearTooltip: () => void;
}) {
  return (
    <nav className={styles.sidebarNav} id="sidebar-nav" onScroll={onClearTooltip}>
      <div className={styles.navSection}>
        {items.map((item) => {
          const itemTooltip = item.badge !== undefined ? `${item.label} (${item.badge})` : item.label;
          return (
            <React.Fragment key={item.href}>
              {item.dividerBefore ? <div className={styles.navDivider} /> : null}
              <Link
                href={item.href}
                prefetch={true}
                className={`${styles.navItem}${item.active ? ` ${styles.active}` : ""}`}
                title={isCollapsedRail ? undefined : item.label}
                aria-label={item.label}
                onClick={onCloseMobile}
                onMouseEnter={(e) => onShowTooltip(e, itemTooltip)}
                onMouseLeave={onClearTooltip}
                onFocus={(e) => onShowTooltip(e, itemTooltip)}
                onBlur={onClearTooltip}
              >
                <span className={styles.navIcon}>
                  <QrewIcon name={item.icon} />
                </span>
                <span className={styles.navLabel}>{item.label}</span>
                {item.badge !== undefined ? (
                  <span className={styles.navBadge}>{item.badge}</span>
                ) : null}
              </Link>
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
}

export function SidebarFooterSection({
  userFooter,
  footerAction,
  isCollapsedRail,
  onFooterClick,
  onShowTooltip,
  onClearTooltip,
}: {
  userFooter: SidebarConfig["userFooter"];
  footerAction: SidebarConfig["footerAction"];
  isCollapsedRail: boolean;
  onFooterClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onShowTooltip: TooltipHandler;
  onClearTooltip: () => void;
}) {
  return (
    <div
      className={`${styles.sidebarFooter}${userFooter ? ` ${styles.sidebarFooterUser}` : ""}${footerAction || userFooter ? "" : ` ${styles.sidebarFooterHidden}`}`}
      id="sidebar-footer"
    >
      {userFooter ? (
        <div
          className={styles.sidebarUserFooter}
          tabIndex={isCollapsedRail ? 0 : undefined}
          onMouseEnter={(e) => onShowTooltip(e, `${userFooter.name} — ${userFooter.subtitle}`)}
          onMouseLeave={onClearTooltip}
          onFocus={(e) => onShowTooltip(e, `${userFooter.name} — ${userFooter.subtitle}`)}
          onBlur={onClearTooltip}
        >
          <div className={styles.sidebarUserAvatar} aria-hidden="true">
            {userFooter.initials}
          </div>
          <div className={styles.sidebarUserMeta}>
            <strong className={styles.sidebarUserName}>{userFooter.name}</strong>
            <span className={styles.sidebarUserSub}>{userFooter.subtitle}</span>
          </div>
        </div>
      ) : footerAction ? (
        <Link
          href={footerAction.href}
          prefetch={true}
          className={styles.footerActionLink}
          title={isCollapsedRail ? undefined : footerAction.tooltip}
          onClick={onFooterClick}
          onMouseEnter={(e) =>
            onShowTooltip(e, footerAction.tooltip || footerAction.label)
          }
          onMouseLeave={onClearTooltip}
          onFocus={(e) => onShowTooltip(e, footerAction.tooltip || footerAction.label)}
          onBlur={onClearTooltip}
        >
          <span className={styles.footerActionIcon}>
            <QrewIcon name={footerAction.icon} />
          </span>
          <span className={styles.footerActionLabel}>{footerAction.label}</span>
        </Link>
      ) : null}
    </div>
  );
}
