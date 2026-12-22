"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMyOffices } from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { Button, DropdownMenu, QrewIcon } from "@/components/ui";
import { resolveInterfaceSwitch } from "@/lib/interface-switch";
import { parseRouteFromPathname } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import type { WorkspaceId } from "@/lib/types";
import styles from "./InterfaceSwitch.module.css";

const TENANT_SIDE: ReadonlySet<WorkspaceId> = new Set(["tenant", "tenant-super-admin"]);
const OFFICE_SIDE: ReadonlySet<WorkspaceId> = new Set(["office", "office-admin", "office-config"]);

/**
 * The visible switch between the tenant interface and the office workspace. Rendered only for a
 * person who holds both sides in the tenant on screen; with several offices they pick one.
 */
export function InterfaceSwitch({
  workspace,
  tenantId,
}: {
  workspace: WorkspaceId;
  tenantId?: string;
}) {
  const terms = useTerms();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const { snapshot } = useAccess();
  const route = useMemo(() => parseRouteFromPathname(pathname), [pathname]);
  const onTenantSide = TENANT_SIDE.has(workspace);
  const inTenant = (onTenantSide || OFFICE_SIDE.has(workspace)) && Boolean(route.tenantSlug);
  // `my-offices` is a tenant member's call: a platform session holds no grant to make it with.
  const isMember = Boolean(
    inTenant &&
      tenantId &&
      snapshot?.grants.some(
        (grant) =>
          grant.scope.type !== "platform" &&
          "tenantId" in grant.scope &&
          grant.scope.tenantId?.toLowerCase() === tenantId.toLowerCase()
      )
  );
  const offices = useMyOffices(isMember ? (tenantId ?? "") : "");

  const targets =
    isMember && tenantId && route.tenantSlug
      ? resolveInterfaceSwitch({
          snapshot,
          tenantId,
          tenantSlug: route.tenantSlug,
          offices: offices.data ?? [],
        })
      : null;
  if (!targets) return null;

  const officeLabel = `${terms.Office} workspace`;
  const current = targets.offices.find((office) => office.slug === route.officeSlug);
  const officeContent = (
    <>
      <QrewIcon name="building2" size={14} />
      <span className={styles.label}>{officeLabel}</span>
    </>
  );
  const officeClass = `${styles.option}${onTenantSide ? "" : ` ${styles.active}`}`;

  return (
    <nav className={styles.switch} aria-label="Switch interface" data-testid="interface-switch">
      <Link
        href={targets.tenantHref}
        className={`${styles.option}${onTenantSide ? ` ${styles.active}` : ""}`}
        aria-current={onTenantSide ? "page" : undefined}
        aria-label={`${terms.Tenant} interface`}
        title={`${terms.Tenant} interface`}
      >
        <QrewIcon name="offices" size={14} />
        <span className={styles.label}>{terms.Tenant} interface</span>
      </Link>
      {targets.offices.length === 1 ? (
        <Link
          href={targets.offices[0].href}
          className={officeClass}
          aria-current={onTenantSide ? undefined : "page"}
          aria-label={officeLabel}
          title={`${officeLabel}: ${targets.offices[0].name}`}
        >
          {officeContent}
        </Link>
      ) : (
        <DropdownMenu
          align="right"
          trigger={
            <Button
              variant="ghost"
              size="sm"
              className={officeClass}
              aria-label={officeLabel}
              title={current ? `${officeLabel}: ${current.name}` : officeLabel}
            >
              {officeContent}
              <QrewIcon name="chevronDown" size={14} />
            </Button>
          }
          items={targets.offices.map((office) => ({
            id: office.id,
            label: office.id === current?.id ? `${office.name} (current)` : office.name,
            onSelect: () => router.push(office.href),
          }))}
        />
      )}
    </nav>
  );
}
