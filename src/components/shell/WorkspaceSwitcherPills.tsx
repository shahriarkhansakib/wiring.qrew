"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useAccess } from "@/components/providers/AccessProvider";
import { Button, QrewIcon } from "@/components/ui";
import type { AccessSnapshotDto } from "@/contracts";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { parseRouteFromPathname, SEED_SLUGS } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import {
  getWorkspaceSwitcherLinks,
  type WorkspaceSwitcherItem,
} from "./workspace-switcher-links";

export type { WorkspaceSwitcherItem } from "./workspace-switcher-links";

interface WorkspaceSwitcherPillsProps<TItem extends WorkspaceSwitcherItem = WorkspaceSwitcherItem> {
  mode?: "navigate" | "select";
  items?: readonly TItem[];
  selectedId?: string | null;
  onSelect?: (preset: TItem) => void;
  ariaLabel?: string;
  className?: string;
}

const SLUG_TO_TENANT_ID: Record<string, string> = {
  [SEED_SLUGS.tenant.sst]: SEED_IDS.tenant.sst,
  [SEED_SLUGS.tenant.apex]: SEED_IDS.tenant.apex,
  [SEED_SLUGS.tenant.meridian]: SEED_IDS.tenant.meridian,
};

const SLUG_TO_OFFICE_ID: Record<string, string> = {
  [SEED_SLUGS.office.chittagong]: SEED_IDS.office.chittagong,
  [SEED_SLUGS.office.mongla]: SEED_IDS.office.mongla,
  [SEED_SLUGS.office.dhaka]: SEED_IDS.office.dhaka,
  [SEED_SLUGS.office.sylhet]: SEED_IDS.office.sylhet,
};

function isHrefAllowed(href: string | undefined, snapshot: AccessSnapshotDto): boolean {
  if (!href) return true;
  const parsed = parseRouteFromPathname(href);
  const policy = getRoutePolicy(parsed.workspace, parsed.view, parsed.isProfile);
  const tenantId = parsed.tenantSlug ? SLUG_TO_TENANT_ID[parsed.tenantSlug] : undefined;
  const officeId = parsed.officeSlug ? SLUG_TO_OFFICE_ID[parsed.officeSlug] : undefined;
  return evaluateRoutePolicy(policy, snapshot, {
    tenantId,
    officeId,
    deptId: parsed.deptId,
    userId: parsed.userId,
  }).allowed;
}

export function WorkspaceSwitcherPills<
  TItem extends WorkspaceSwitcherItem = WorkspaceSwitcherItem,
>({
  mode = "navigate",
  items,
  selectedId = null,
  onSelect,
  ariaLabel = "Workspaces",
  className = "",
}: WorkspaceSwitcherPillsProps<TItem>) {
  const { snapshot } = useAccess();

  const pillItems = useMemo(() => {
    const base = (items ?? getWorkspaceSwitcherLinks()) as readonly TItem[];
    if (mode !== "navigate" || !snapshot) return base;
    return base.flatMap((item): TItem[] => {
      if (item.splitLinks && item.splitLinks.length > 0) {
        const allowedSplit = item.splitLinks.filter((seg) => isHrefAllowed(seg.href, snapshot));
        if (allowedSplit.length === 0) return [];
        return [{ ...item, splitLinks: allowedSplit }];
      }
      return isHrefAllowed(item.href, snapshot) ? [item] : [];
    });
  }, [items, mode, snapshot]);

  return (
    <div
      className={`workspace-tabs${className ? ` ${className}` : ""}`}
      role={mode === "navigate" ? "tablist" : "group"}
      aria-label={ariaLabel}
    >
      {pillItems.map((item) => {
        const isSelected = mode === "select" && selectedId === item.id;
        const inner = (
          <>
            {item.icon ? (
              <span className={`ws-tab-icon ${item.indicatorClass}`} aria-hidden="true">
                <QrewIcon name={item.icon} size={13} />
              </span>
            ) : (
              <span className={`ws-tab-indicator ${item.indicatorClass}`} aria-hidden="true" />
            )}
            <span className="ws-tab-text">{item.label}</span>
          </>
        );

        if (mode === "select") {
          return (
            <Button
              key={item.id}
              variant="ghost"
              size="sm"
              className={`workspace-tab${isSelected ? " active" : ""}`}
              title={`Fill demo credentials for ${item.label}`}
              aria-pressed={isSelected}
              data-testid={`demo-pill-${item.id}`}
              onClick={() => onSelect?.(item)}
            >
              {inner}
            </Button>
          );
        }

        if (item.splitLinks && item.splitLinks.length > 0) {
          return (
            <div
              key={item.id}
              className="workspace-tab workspace-tab-split"
              role="group"
              aria-label={item.title}
            >
              {item.icon ? (
                <span className={`ws-tab-icon ${item.indicatorClass}`} aria-hidden="true">
                  <QrewIcon name={item.icon} size={13} />
                </span>
              ) : (
                <span className={`ws-tab-indicator ${item.indicatorClass}`} aria-hidden="true" />
              )}
              {item.splitLinks.map((seg, idx) => (
                <React.Fragment key={seg.id}>
                  {idx > 0 ? (
                    <span className="ws-split-sep" aria-hidden="true">
                      /
                    </span>
                  ) : null}
                  <Link
                    href={seg.href}
                    className="ws-split-link"
                    role="tab"
                    title={seg.title}
                  >
                    {seg.label}
                  </Link>
                </React.Fragment>
              ))}
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href ?? "/"}
            className="workspace-tab"
            role="tab"
            title={item.title}
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}
