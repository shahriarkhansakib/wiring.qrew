"use client";

import React from "react";
import Link from "next/link";
import { isApiError, useTenantOverview, useUpdateTenant } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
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
import { TENANT_WORKSPACE_ERROR_CODES } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { EditTenantModalContent } from "./TenantWorkspaceModals";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantOverviewView.module.css";

export function TenantOverviewView({ tenantId }: { tenantId: string }) {
  const { data: tenant, isLoading, isError, error, refetch } = useTenantOverview(tenantId);
  const updateTenant = useUpdateTenant();
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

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

  if (isError) {
    if (isApiError(error) && error.code === TENANT_WORKSPACE_ERROR_CODES.tenantNotFound) {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(error) && error.status === 403;
    return (
      <Alert
        variant="danger"
        title={isForbidden ? "Access denied" : "Unable to load tenant overview"}
        description={
          isApiError(error)
            ? error.message
            : "An unexpected error occurred while loading this tenant."
        }
        action={
          isForbidden ? undefined : (
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Retry
            </Button>
          )
        }
      />
    );
  }

  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }

  const handleEditTenant = () => {
    openModal({
      title: `Edit Tenant: ${tenant.name}`,
      content: <EditTenantModalContent tenantId={tenant.id} onCancel={closeModal} />,
    });
  };

  const handleToggleStatus = () => {
    const isCurrentlyActive = tenant.lifecycleStatus === "active";
    const nextStatus = isCurrentlyActive ? "suspended" : "active";
    const actionVerb = nextStatus === "active" ? "activate" : "suspend";

    confirmDialog({
      title: `${nextStatus === "active" ? "Activate" : "Suspend"} Tenant`,
      message: `Are you sure you want to ${actionVerb} this tenant? Suspended tenants and their offices cannot access operational endpoints.`,
      confirmText: nextStatus === "active" ? "Activate" : "Suspend",
      confirmClass: nextStatus === "active" ? "btn-primary" : "btn-danger",
      onConfirm: async () => {
        try {
          await updateTenant.mutateAsync({
            tenantId: tenant.id,
            body: { lifecycleStatus: nextStatus },
          });
          showToast(`Tenant status updated to ${formatLifecycleLabel(nextStatus)}.`, "success");
        } catch (err) {
          showToast(
            isApiError(err) ? err.message : "Failed to update tenant status.",
            "danger"
          );
        }
      },
    });
  };

  return (
    <Stack direction="vertical" gap="5">
      <Section
        variant="surface"
        title={tenant.name}
        badge={<StatusBadge status={formatLifecycleLabel(tenant.lifecycleStatus)} />}
        actions={
          <Stack direction="horizontal" gap="2" wrap>
            <Button
              id="btn-edit-tenant-header"
              variant="secondary"
              leftIcon={<QrewIcon name="edit" />}
              onClick={handleEditTenant}
            >
              Edit Tenant
            </Button>
            <Button
              id="btn-toggle-tenant-header"
              variant="outline"
              loading={updateTenant.isPending}
              onClick={handleToggleStatus}
            >
              {tenant.lifecycleStatus === "active" ? "Suspend Tenant" : "Activate Tenant"}
            </Button>
          </Stack>
        }
      >
        <DescriptionList
          variant="bordered"
          columns={{ base: 1, sm: 2, lg: 3 }}
          items={[
            {
              id: "tenant-id",
              label: "Tenant ID",
              value: <span className={styles.idBadge}>{tenant.id}</span>,
            },
            { id: "owner-name", label: "Tenant Owner", value: tenant.ownerName },
            { id: "owner-email", label: "Owner Email", value: tenant.ownerEmail },
            { id: "office-count", label: "Total Offices", value: tenant.officeCount },
            { id: "member-count", label: "Total Members", value: tenant.memberCount },
            {
              id: "created-at",
              label: "Created Date",
              value: formatIsoDate(tenant.createdAt),
            },
          ]}
        />
      </Section>

      <Grid columns={{ base: 1, md: 3 }} gap="4">
        <StatCard
          label="Branch Offices"
          value={tenant.offices.length}
          hint="Active locations"
          icon={<QrewIcon name="offices" />}
        />
        <StatCard
          label="Organization Members"
          value={tenant.members.length}
          hint="Verified personnel"
          icon={<QrewIcon name="users" />}
        />
        <StatCard
          label="Tenant Admin"
          value={tenant.ownerName}
          hint="Scoped admin"
          icon={
            <span className={styles.warningIcon}>
              <QrewIcon name="roles" />
            </span>
          }
        />
      </Grid>

      <Grid columns={{ base: 1, lg: 2 }} gap="5">
        <Section variant="surface" title="Branch Offices">
          {tenant.offices.length === 0 ? (
            <EmptyState
              size="sm"
              title="No branch offices yet"
              description="Create a branch office in the Offices tab to assign staff and manage operations."
            />
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Office Name</th>
                    <th scope="col">Location</th>
                    <th scope="col">Staff</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {tenant.offices.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link
                          href={routes.office(
                            tenant.slug as TenantSlug,
                            o.slug as OfficeSlug,
                            "overview"
                          )}
                          className={styles.officeLink}
                        >
                          {o.name}
                        </Link>
                      </td>
                      <td>{o.location}</td>
                      <td>{o.staffCount} staff</td>
                      <td>
                        <StatusBadge status={formatLifecycleLabel(o.lifecycleStatus)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Section>

        <Section variant="surface" title="Tenant Members">
          {tenant.members.length === 0 ? (
            <EmptyState
              size="sm"
              title="No members in this tenant"
              description="Add or invite members in the Members tab."
            />
          ) : (
            <Stack direction="vertical" gap="2">
              {tenant.members.map((m) => (
                <div key={m.id} className={styles.memberRow}>
                  <div className={styles.memberInfo}>
                    <div className={styles.memberName}>{m.user.name}</div>
                    <div className={styles.memberEmail}>{m.user.email}</div>
                  </div>
                  <RoleBadge roleName={m.tenantRole} level="tenant" />
                </div>
              ))}
            </Stack>
          )}
        </Section>
      </Grid>
    </Stack>
  );
}
