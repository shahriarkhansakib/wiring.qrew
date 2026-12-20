"use client";

import React from "react";
import Link from "next/link";
import { QrewIcon, Tooltip } from "@/components/ui";
import type { AccessCheckReason } from "@/lib/access";
import type { SidebarConfig, SidebarFooterAction, SidebarNavItem } from "@/lib/workspace-config";
import styles from "./Sidebar.module.css";
import { terms } from "@/lib/terms";

type TooltipHandler = (
  e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
  text: string
) => void;

export interface AuthorizedSidebarNavItem extends SidebarNavItem {
  disabledReason?: Exclude<AccessCheckReason, "loading" | "no-grant">;
}

export interface AuthorizedSidebarFooterAction extends SidebarFooterAction {
  disabledReason?: Exclude<AccessCheckReason, "loading" | "no-grant">;
}

function getDisabledTooltip(reason: Exclude<AccessCheckReason, "loading" | "no-grant">): string {
  return reason === "not-entitled"
    ? `Not enabled for this ${terms.office}`
    : "Session expired — refresh to restore access";
}

export function SidebarNavSection({
  items,
  isCollapsedRail,
  onCloseMobile,
  onShowTooltip,
  onClearTooltip,
}: {
  items: readonly AuthorizedSidebarNavItem[];
  isCollapsedRail: boolean;
  onCloseMobile: () => void;
  onShowTooltip: TooltipHandler;
  onClearTooltip: () => void;
}) {
  return (
    <nav className={styles.sidebarNav} id="sidebar-nav" onScroll={onClearTooltip}>
      <div className={styles.navSection}>
        {items.map((item, idx) => {
          const prevGroup = idx > 0 ? items[idx - 1]?.groupLabel : undefined;
          const showGroupLabel = Boolean(item.groupLabel && item.groupLabel !== prevGroup);
          const tooltipParts = [item.label];
          if (item.badge !== undefined) tooltipParts.push(`(${item.badge})`);
          if (item.underConstruction) tooltipParts.push("— Under construction");
          const itemTooltip = tooltipParts.join(" ");
          const inner = (
            <>
              <span className={styles.navIcon}>
                <QrewIcon name={item.icon} />
              </span>
              <span className={styles.navLabel}>{item.label}</span>
              {item.underConstruction ? (
                <span className={styles.navUnderConstructionBadge}>Under construction</span>
              ) : null}
              {item.badge !== undefined ? (
                <span className={styles.navBadge}>{item.badge}</span>
              ) : null}
            </>
          );

          return (
            <React.Fragment key={item.href}>
              {item.dividerBefore ? <div className={styles.navDivider} /> : null}
              {showGroupLabel ? (
                <div className={styles.navGroupLabel}>{item.groupLabel}</div>
              ) : null}
              {item.disabledReason ? (
                <Tooltip content={getDisabledTooltip(item.disabledReason)} placement="top">
                  <span
                    className={`${styles.navItem} ${styles.navItemDisabled}`}
                    aria-disabled="true"
                    aria-label={item.label}
                    onMouseEnter={(e) =>
                      onShowTooltip(e, `${item.label} — ${getDisabledTooltip(item.disabledReason!)}`)
                    }
                    onMouseLeave={onClearTooltip}
                  >
                    {inner}
                  </span>
                </Tooltip>
              ) : (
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
                  {inner}
                </Link>
              )}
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
  footerAction: AuthorizedSidebarFooterAction | null;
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
        footerAction.disabledReason ? (
          <Tooltip content={getDisabledTooltip(footerAction.disabledReason)} placement="top">
            <span
              className={`${styles.footerActionLink} ${styles.footerActionDisabled}`}
              aria-disabled="true"
            >
              <span className={styles.footerActionIcon}>
                <QrewIcon name={footerAction.icon} />
              </span>
              <span className={styles.footerActionLabel}>{footerAction.label}</span>
            </span>
          </Tooltip>
        ) : (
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
        )
      ) : null}
    </div>
  );
}
