"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  isApiError,
  useTenantPortalSummary,
  useTenantWorkspaceOffices,
  useUpdateTenantWorkspaceOffice,
} from "@/api";
import { useAccess, useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  type DataTableColumn,
  EmptyState,
  Input,
  PageHeader,
  QrewIcon,
  Section,
  Skeleton,
  Stack,
  StatusBadge,
  Toolbar,
} from "@/components/ui";
import type { OfficeDto, OfficeWithOwnerDto } from "@/contracts";
import { hasOfficeAccess } from "@/lib/access";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { formatTermCount, useTerms } from "@/lib/terms";
import { OfficeOwnerCell } from "./OfficeOwnerCell";
import { OfficeRowMenu } from "./OfficeRowMenu";
import { CreateOfficeModalContent, EditOfficeModalContent } from "./TenantWorkspaceModals";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantOfficesView.module.css";

export function TenantOfficesView({
  tenantId,
  tenantSlug,
}: {
  tenantId: string;
  tenantSlug: string;
}) {
  const router = useRouter();
  const t = useTerms();
  const { snapshot } = useAccess();
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const canCreateOffice = useCan("office.create", tenantScope).allowed;
  const canUpdateOffice = useCan("office.update", tenantScope).allowed;
  const canAssignOwner = useCan("tenant.office.assign_owner", tenantScope).allowed;
  // Archive and restore are Tenant Owner only: a key no other role can hold.
  const canArchiveOffice = useCan("tenant.owner.manage", tenantScope).allowed;

  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const portalQuery = useTenantPortalSummary(tenantSlug);
  const updateOffice = useUpdateTenantWorkspaceOffice(tenantId);
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [searchTerm, setSearchTerm] = useState("");

  const offices = useMemo(() => officesQuery.data ?? [], [officesQuery.data]);
  const filter = searchTerm.toLowerCase().trim();
  const filteredOffices = useMemo(() => {
    if (!filter) return offices;
    return offices.filter(
      (o) =>
        o.name.toLowerCase().includes(filter) ||
        o.slug.toLowerCase().includes(filter) ||
        o.id.toLowerCase().includes(filter)
    );
  }, [offices, filter]);

  if (officesQuery.isLoading || portalQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title={t.Offices} />
        <Skeleton height="56px" />
        <Skeleton height="92px" />
        <Skeleton height="92px" />
      </Stack>
    );
  }

  const queryError = officesQuery.error ?? portalQuery.error;
  if (officesQuery.isError || portalQuery.isError) {
    if (isApiError(queryError) && queryError.code === "TENANT_NOT_FOUND") {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title={t.Offices} />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : `Unable to load ${t.offices}`}
          description={
            isApiError(queryError)
              ? queryError.message
              : `An unexpected error occurred while loading ${t.offices}.`
          }
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void officesQuery.refetch();
                  void portalQuery.refetch();
                }}
              >
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  const tenant = portalQuery.data;
  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }
  const brandedTenantSlug = tenant.slug as TenantSlug;

  const handleOpenCreate = () => {
    openModal({
      title: `Create ${t.Office} for ${tenant.name}`,
      content: <CreateOfficeModalContent tenantId={tenantId} onCancel={closeModal} />,
    });
  };

  const handleOpenEdit = (office: OfficeDto) => {
    openModal({
      title: `Edit ${t.Office}: ${office.name}`,
      content: <EditOfficeModalContent tenantId={tenantId} office={office} onCancel={closeModal} />,
    });
  };

  const handleToggleStatus = (office: OfficeDto) => {
    const nextStatus = office.status === "active" ? "archived" : "active";
    const nextLabel = nextStatus === "active" ? "Activate" : "Archive";
    confirmDialog({
      title: `${nextLabel} ${t.Office}`,
      message:
        nextStatus === "archived"
          ? `Archive ${t.office} "${office.name}"? Archived ${t.offices} can be reactivated later.`
          : `Reactivate ${t.office} "${office.name}"?`,
      confirmText: nextLabel,
      confirmClass: nextStatus === "active" ? "btn-primary" : "btn-danger",
      onConfirm: async () => {
        try {
          await updateOffice.mutateAsync({
            officeId: office.id,
            body: { status: nextStatus },
          });
          showToast(`${t.Office} marked as ${formatLifecycleLabel(nextStatus)}.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Status update failed", "danger");
        }
      },
    });
  };

  const handleSwitchToOfficeAdmin = (officeSlug: OfficeSlug) => {
    confirmDialog({
      title: `Switch to ${t.Office} Admin`,
      message: `Are you sure you want to switch to ${t.Office} Admin?`,
      confirmText: "Continue",
      confirmClass: "btn-primary",
      icon: "settings",
      showDoNotAskAgain: true,
      doNotAskAgainKey: "qrew_skip_confirm_switch_office_admin",
      onConfirm: () => {
        router.push(routes.officeAdmin(brandedTenantSlug, officeSlug, "overview"));
      },
    });
  };

  const columns: DataTableColumn<OfficeWithOwnerDto>[] = [
    {
      key: "name",
      header: t.Office,
      render: (off) => (
        <div className={styles.colIdentity}>
          <div className={styles.officeIconWrap} aria-hidden="true">
            <QrewIcon name="building2" />
          </div>
          {/* Office pages open for the people assigned there, never for a tenant role alone. */}
          {hasOfficeAccess(snapshot, off.id) ? (
            <Link
              href={routes.office(brandedTenantSlug, off.slug as OfficeSlug)}
              className={styles.officeName}
              title={`Open ${t.Office}`}
            >
              {off.name}
            </Link>
          ) : (
            <span
              className={styles.officeName}
              title={`You are not assigned to this ${t.office}`}
            >
              {off.name}
            </span>
          )}
        </div>
      ),
    },
    {
      key: "owner",
      header: "Owner",
      render: (off) => (
        <OfficeOwnerCell tenantId={tenantId} office={off} canAssign={canAssignOwner} />
      ),
    },
    { key: "slug", header: "Slug", render: (off) => off.slug },
    {
      key: "createdAt",
      header: "Created",
      noWrap: true,
      render: (off) => formatIsoDate(off.createdAt),
    },
    {
      key: "status",
      header: "Status",
      noWrap: true,
      render: (off) => <StatusBadge status={formatLifecycleLabel(off.status)} />,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (off) => (
        <div className={styles.colActions}>
          {canUpdateOffice ? (
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              title={`Edit ${t.Office} Details`}
              aria-label={`Edit ${off.name}`}
              onClick={() => handleOpenEdit(off)}
            >
              <QrewIcon name="edit" />
            </Button>
          ) : null}
          <OfficeRowMenu
            office={off}
            tenantId={tenantId}
            tenantSlug={brandedTenantSlug}
            onOpenAdmin={handleSwitchToOfficeAdmin}
            onEdit={canUpdateOffice ? handleOpenEdit : undefined}
            onToggleStatus={canArchiveOffice ? handleToggleStatus : undefined}
          />
        </div>
      ),
    },
  ];

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title={t.Offices}
        actions={
          canCreateOffice ? (
            <Button
              id="btn-create-office"
              variant="primary"
              leftIcon={<QrewIcon name="plus" />}
              onClick={handleOpenCreate}
            >
              Create {t.Office}
            </Button>
          ) : undefined
        }
      />

      <Section variant="surface">
        <Stack direction="vertical" gap="4">
          <Toolbar
            variant="plain"
            start={
              <div className={styles.searchWrap}>
                <Input
                  id="tree-search-input"
                  leftIcon={<QrewIcon name="search" />}
                  placeholder={`Search ${t.offices}...`}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            }
            end={
              <Badge id="offices-count-badge" variant="neutral">
                {formatTermCount(offices.length, "office", { capitalize: true, dictionary: t })}
              </Badge>
            }
          />

          <div id="tree-root-list">
            {filteredOffices.length === 0 ? (
              <EmptyState
                title={filter ? `No matching ${t.offices}` : `No ${t.offices} created yet`}
                description={
                  filter
                    ? `No ${t.offices} match "${filter}"`
                    : `No ${t.offices} created yet under this organization.`
                }
                action={
                  canCreateOffice ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<QrewIcon name="plus" />}
                      onClick={handleOpenCreate}
                    >
                      Create {t.Office}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <DataTable
                columns={columns}
                rows={filteredOffices}
                rowKey={(off) => off.id}
                ariaLabel={t.Offices}
              />
            )}
          </div>
        </Stack>
      </Section>
    </Stack>
  );
}
