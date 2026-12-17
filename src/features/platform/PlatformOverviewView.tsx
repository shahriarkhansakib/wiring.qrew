"use client";

import React from "react";
import Link from "next/link";
import { isApiError, usePlatformSummary } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Button,
  EmptyState,
  Grid,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { formatIsoDateShort } from "@/lib/summary-format";
import { useTerms } from "@/lib/terms";
import styles from "./PlatformOverviewView.module.css";

export function PlatformOverviewView() {
  const t = useTerms();
  const canReadStatus = useCan("platform:status:read", { type: "platform" }).allowed;
  const summaryQuery = usePlatformSummary({ enabled: canReadStatus });

  if (!canReadStatus) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Platform Dashboard"
          description={`Overview of ${t.tenants} and ${t.offices} across the platform.`}
        />
        <EmptyState
          variant="card"
          icon="shield"
          title="No summary tiles available"
          description={`Your role does not include platform status summary permissions.`}
        />
      </Stack>
    );
  }

  if (summaryQuery.isPending) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Loading platform dashboard…</span>
        <PageHeader
          title="Platform Dashboard"
          description={`Overview of ${t.tenants} and ${t.offices} across the platform.`}
        />
        <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
          {[0, 1, 2, 3].map((idx) => (
            <Skeleton key={idx} height="104px" />
          ))}
        </Grid>
        <Skeleton height="220px" />
      </Stack>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    const err = summaryQuery.error;
    const isForbidden = isApiError(err) && err.isForbidden;
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader
          title="Platform Dashboard"
          description={`Overview of ${t.tenants} and ${t.offices} across the platform.`}
        />
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : "Unable to load platform summary"}
          description={
            isApiError(err) ? err.message : "Could not load platform summary right now."
          }
          action={
            isForbidden ? undefined : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void summaryQuery.refetch()}
                loading={summaryQuery.isFetching}
              >
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const { tenants, officeCount, recentTenants } = summaryQuery.data;

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Platform Dashboard"
        description={`Overview of ${t.tenants} and ${t.offices} across the platform.`}
      />

      <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
        <StatCard
          label={`Total ${t.Tenants}`}
          value={tenants.total}
          hint="Provisioned organizations"
          icon={<QrewIcon name="building2" size={16} />}
        />
        <StatCard
          label={`Active ${t.Tenants}`}
          value={tenants.active}
          hint="Live portals"
          icon={<QrewIcon name="check" size={16} />}
        />
        <StatCard
          label={`Suspended ${t.Tenants}`}
          value={tenants.suspended}
          hint="Paused access"
          icon={<QrewIcon name="alert" size={16} />}
        />
        <StatCard
          label={`Active ${t.Offices}`}
          value={officeCount}
          hint={`Across all ${t.tenants}`}
          icon={<QrewIcon name="offices" size={16} />}
        />
      </Grid>

      <Section
        variant="surface"
        title={`Recently created ${t.tenants}`}
        actions={
          <Link href={routes.platform("tenants")} className={styles.sectionLink}>
            <span>View all {t.tenants}</span>
            <QrewIcon name="arrowRight" size={14} />
          </Link>
        }
      >
        {recentTenants.length === 0 ? (
          <EmptyState
            size="sm"
            icon="building2"
            title={`No ${t.tenants} yet`}
            description={`Created ${t.tenants} will appear here.`}
          />
        ) : (
          <Stack gap="2-5">
            {recentTenants.map((tenant) => (
              <div key={tenant.id} className={styles.tenantRow}>
                <div className={styles.tenantInfo}>
                  <Link
                    href={routes.tenant(tenant.slug as TenantSlug, "overview")}
                    className={styles.tenantName}
                  >
                    {tenant.name}
                  </Link>
                  <div className={styles.tenantMeta}>
                    <code className={styles.slugText}>/t/{tenant.slug}</code>
                    <span>Created {formatIsoDateShort(tenant.createdAt)}</span>
                  </div>
                </div>
                <StatusBadge status={tenant.status} />
              </div>
            ))}
          </Stack>
        )}
      </Section>
    </Stack>
  );
}
