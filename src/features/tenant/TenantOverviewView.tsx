"use client";

import React from "react";
import Link from "next/link";
import {
  isApiError,
  useTenantMembers,
  useTenantPortalSummary,
  useTenantWorkspaceOffices,
} from "@/api";
import {
  Alert,
  Button,
  DescriptionList,
  EmptyState,
  Grid,
  QrewIcon,
  RoleBadge,
  Section,
  Skeleton,
  Stack,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { formatTermCount, useTerms } from "@/lib/terms";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantOverviewView.module.css";

export function TenantOverviewView({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const t = useTerms();
  const portalQuery = useTenantPortalSummary(tenantSlug);
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const membersQuery = useTenantMembers(tenantId);

  const isLoading = portalQuery.isLoading || officesQuery.isLoading || membersQuery.isLoading;
  if (isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <Skeleton height="180px" />
        <Grid columns={{ base: 1, md: 3 }} gap="4">
          <Skeleton height="100px" />
          <Skeleton height="100px" />
          <Skeleton height="100px" />
        </Grid>
        <Grid columns={{ base: 1, lg: 2 }} gap="5">
          <Skeleton height="220px" />
          <Skeleton height="220px" />
        </Grid>
      </Stack>
    );
  }

  const queryError = portalQuery.error ?? officesQuery.error ?? membersQuery.error;
  if (portalQuery.isError || officesQuery.isError || membersQuery.isError) {
    if (isApiError(queryError) && queryError.code === "TENANT_NOT_FOUND") {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Alert
        variant="danger"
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
                void officesQuery.refetch();
                void membersQuery.refetch();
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
  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  const offices = officesQuery.data ?? [];
  const members = membersQuery.data ?? [];
  const activeOffices = offices.filter((o) => o.status === "active").length;
  const activeMembers = members.filter((m) => m.status === "active").length;
  const brandedTenantSlug = tenant.slug as TenantSlug;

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
            { id: "office-count", label: `Total ${t.Offices}`, value: offices.length },
            { id: "member-count", label: `Total ${t.Members}`, value: members.length },
          ]}
        />
      </Section>

      <Grid columns={{ base: 1, md: 3 }} gap="4">
        <StatCard
          label={t.Offices}
          value={offices.length}
          hint={`${activeOffices} active location${activeOffices === 1 ? "" : "s"}`}
          icon={<QrewIcon name="offices" />}
        />
        <StatCard
          label={`Organization ${t.Members}`}
          value={members.length}
          hint={`${formatTermCount(activeMembers, "member", { dictionary: t }).replace(/^(\d+)\s+/, "$1 active ")}`}
          icon={<QrewIcon name="users" />}
        />
        <StatCard
          label="Portal Status"
          value={formatLifecycleLabel(tenant.status)}
          hint={`/t/${tenant.slug}`}
          icon={
            <span className={styles.warningIcon}>
              <QrewIcon name="globe" />
            </span>
          }
        />
      </Grid>

      <Grid columns={{ base: 1, lg: 2 }} gap="5">
        <Section variant="surface" title={t.Offices}>
          {offices.length === 0 ? (
            <EmptyState
              size="sm"
              title={`No ${t.offices} yet`}
              description={`Create a new ${t.office} in the ${t.Offices} tab to assign staff and manage operations.`}
            />
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">{t.Office} Name</th>
                    <th scope="col">Slug</th>
                    <th scope="col">Created</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {offices.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link
                          href={routes.office(
                            brandedTenantSlug,
                            o.slug as OfficeSlug
                          )}
                          className={styles.officeLink}
                        >
                          {o.name}
                        </Link>
                      </td>
                      <td>{o.slug}</td>
                      <td>{formatIsoDate(o.createdAt)}</td>
                      <td>
                        <StatusBadge status={formatLifecycleLabel(o.status)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section variant="surface" title={`${t.Tenant} ${t.Members}`}>
          {members.length === 0 ? (
            <EmptyState
              size="sm"
              title={`No ${t.members} in this ${t.tenant}`}
              description={`Invite ${t.members} in the ${t.Members} tab.`}
            />
          ) : (
            <Stack direction="vertical" gap="2">
              {members.map((m) => (
                <div key={m.id} className={styles.memberRow}>
                  <div className={styles.memberInfo}>
                    <div className={styles.memberName}>{m.name}</div>
                    <div className={styles.memberEmail}>{m.email}</div>
                  </div>
                  <RoleBadge roleName={m.roleName} level="tenant" />
                </div>
              ))}
            </Stack>
          )}
        </Section>
      </Grid>
    </Stack>
  );
}
