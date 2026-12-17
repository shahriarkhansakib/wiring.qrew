"use client";

import React from "react";
import Link from "next/link";
import { isApiError, useTenantPortalSummary, useTenantSummary } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Button,
  DescriptionList,
  EmptyState,
  Grid,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { formatTodayInTimeZone } from "@/lib/summary-format";
import { useTerms } from "@/lib/terms";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantOverviewView.module.css";

interface SummaryTile {
  id: string;
  label: string;
  value: number;
  hint: string;
  icon: React.ReactNode;
  href?: string;
}

export function TenantOverviewView({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const t = useTerms();
  const portalQuery = useTenantPortalSummary(tenantSlug);
  const summaryQuery = useTenantSummary(tenantId);

  const canReadOffices = useCan("office:list", { type: "tenant", tenantId }).allowed;
  const canReadMembers = useCan("tenant.member.read", { type: "tenant", tenantId }).allowed;

  const isLoading = portalQuery.isLoading || summaryQuery.isLoading;
  if (isLoading) {
    return (
      <Stack direction="vertical" gap="5" role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading {t.tenant} dashboard…</span>
        <Skeleton height="140px" />
        <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} height="104px" />
          ))}
        </Grid>
      </Stack>
    );
  }

  const queryError = portalQuery.error ?? summaryQuery.error;
  if (portalQuery.isError || summaryQuery.isError) {
    if (isApiError(queryError) && queryError.code === "TENANT_NOT_FOUND") {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Alert
        variant={isForbidden ? "warning" : "danger"}
        title={isForbidden ? "Access denied" : `Unable to load ${t.tenant} overview`}
        description={
          isApiError(queryError)
            ? queryError.message
            : `An unexpected error occurred while loading this ${t.tenant}.`
        }
        action={
          isForbidden ? undefined : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                void portalQuery.refetch();
                void summaryQuery.refetch();
              }}
            >
              Retry
            </Button>
          )
        }
      />
    );
  }

  const tenant = portalQuery.data;
  const summary = summaryQuery.data;
  if (!tenant || !summary) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  const brandedTenantSlug = tenant.slug as TenantSlug;
  const todayLabel = formatTodayInTimeZone(summary.timeZone);
  const tiles: SummaryTile[] = [];

  if (canReadOffices && summary.officeCount !== undefined) {
    tiles.push({
      id: "offices",
      label: t.Offices,
      value: summary.officeCount,
      hint: `Active ${t.offices}`,
      icon: <QrewIcon name="offices" size={16} />,
      href: routes.tenant(brandedTenantSlug, "offices"),
    });
  }

  if (canReadMembers && summary.memberCount !== undefined) {
    tiles.push({
      id: "members",
      label: t.Members,
      value: summary.memberCount,
      hint: `Active ${t.members}`,
      icon: <QrewIcon name="users" size={16} />,
      href: routes.tenant(brandedTenantSlug, "members"),
    });
  }

  if (canReadMembers && summary.pendingInvitations !== undefined) {
    tiles.push({
      id: "invitations",
      label: "Pending Invitations",
      value: summary.pendingInvitations,
      hint: "Awaiting acceptance",
      icon: <QrewIcon name="info" size={16} />,
      href: routes.tenant(brandedTenantSlug, "members"),
    });
  }

  if (summary.todayOrders !== undefined) {
    tiles.push({
      id: "today-orders",
      label: "Today's Orders",
      value: summary.todayOrders,
      hint: `Across ${t.offices} · ${todayLabel} (${summary.timeZone})`,
      icon: <QrewIcon name="activity" size={16} />,
    });
  }

  return (
    <Stack direction="vertical" gap="5">
      <Section
        variant="surface"
        title={tenant.name}
        badge={<StatusBadge status={formatLifecycleLabel(tenant.status)} />}
      >
        <DescriptionList
          variant="bordered"
          columns={{ base: 1, sm: 2, lg: 3 }}
          items={[
            {
              id: "tenant-id",
              label: `${t.Tenant} ID`,
              value: <span className={styles.idBadge}>{tenant.id}</span>,
            },
            { id: "tenant-slug", label: "Portal Slug", value: `/t/${tenant.slug}` },
            { id: "summary-tz", label: "Summary Time Zone", value: summary.timeZone },
          ]}
        />
      </Section>

      {tiles.length === 0 ? (
        <EmptyState
          variant="card"
          icon="shield"
          title="No summary tiles available"
          description={`Your role does not include summary permissions for this ${t.tenant}.`}
        />
      ) : (
        <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
          {tiles.map((tile) => {
            const card = (
              <StatCard
                label={tile.label}
                value={tile.value}
                hint={tile.hint}
                icon={tile.icon}
              />
            );
            return tile.href ? (
              <Link key={tile.id} href={tile.href} className={styles.tileLink}>
                {card}
              </Link>
            ) : (
              <React.Fragment key={tile.id}>{card}</React.Fragment>
            );
          })}
        </Grid>
      )}
    </Stack>
  );
}
