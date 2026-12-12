"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  isApiError,
  useDeleteTenantWorkspaceOffice,
  useTenantOverview,
  useTenantWorkspaceOffices,
  useUpdateTenantWorkspaceOffice,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  DropdownMenu,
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
import { TENANT_WORKSPACE_ERROR_CODES, type TenantOfficeDto } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { EditOfficeModalContent, CreateOfficeModalContent } from "./TenantWorkspaceModals";
import { TenantNotFoundCard } from "./TenantNotFoundCard";
import { formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantOfficesView.module.css";

export function TenantOfficesView({ tenantId }: { tenantId: string }) {
  const router = useRouter();
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const overviewQuery = useTenantOverview(tenantId);
  const updateOffice = useUpdateTenantWorkspaceOffice(tenantId);
  const deleteOffice = useDeleteTenantWorkspaceOffice(tenantId);
  const { openModal, closeModal, confirmDialog, showToast } = useUiFeedback();

  const [searchTerm, setSearchTerm] = useState("");

  const offices = useMemo(() => officesQuery.data ?? [], [officesQuery.data]);
  const filter = searchTerm.toLowerCase().trim();
  const filteredOffices = useMemo(() => {
    if (!filter) return offices;
    return offices.filter(
      (o) =>
        o.name.toLowerCase().includes(filter) ||
        o.id.toLowerCase().includes(filter) ||
        (o.location && o.location.toLowerCase().includes(filter))
    );
  }, [offices, filter]);

  if (officesQuery.isLoading || overviewQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Branch & Facility Offices" />
        <Skeleton height="56px" />
        <Skeleton height="92px" />
        <Skeleton height="92px" />
      </Stack>
    );
  }

  const queryError = officesQuery.error ?? overviewQuery.error;
  if (officesQuery.isError || overviewQuery.isError) {
    if (
      isApiError(queryError) &&
      queryError.code === TENANT_WORKSPACE_ERROR_CODES.tenantNotFound
    ) {
      return <TenantNotFoundCard tenantId={tenantId} />;
    }
    const isForbidden = isApiError(queryError) && queryError.status === 403;
    return (
      <Stack direction="vertical" gap="5">
        <PageHeader title="Branch & Facility Offices" />
        <Alert
          variant="danger"
          title={isForbidden ? "Access denied" : "Unable to load offices"}
          description={
            isApiError(queryError)
              ? queryError.message
              : "An unexpected error occurred while loading branch offices."
          }
          action={
            isForbidden ? undefined : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void officesQuery.refetch();
                  void overviewQuery.refetch();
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

  const tenant = overviewQuery.data;
  if (!tenant) {
    return <TenantNotFoundCard tenantId={tenantId} />;
  }
  const tenantSlug = tenant.slug as TenantSlug;

  const handleOpenCreate = () => {
    openModal({
      title: `Create Office for ${tenant.name}`,
      content: <CreateOfficeModalContent tenantId={tenantId} onCancel={closeModal} />,
    });
  };

  const handleOpenEdit = (office: TenantOfficeDto) => {
    openModal({
      title: `Edit Office: ${office.name}`,
      content: <EditOfficeModalContent tenantId={tenantId} office={office} onCancel={closeModal} />,
    });
  };

  const handleToggleStatus = (office: TenantOfficeDto) => {
    const nextStatus = office.lifecycleStatus === "active" ? "suspended" : "active";
    const nextLabel = formatLifecycleLabel(nextStatus);
    confirmDialog({
      title: `${nextLabel === "Active" ? "Activate" : "Suspend"} Office`,
      message: `Change office status to "${nextLabel}"?`,
      confirmText: nextLabel === "Active" ? "Activate" : "Suspend",
      confirmClass: nextLabel === "Active" ? "btn-primary" : "btn-danger",
      onConfirm: async () => {
        try {
          await updateOffice.mutateAsync({
            officeId: office.id,
            body: { lifecycleStatus: nextStatus },
          });
          showToast(`Office marked as ${nextLabel}.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Status update failed", "danger");
        }
      },
    });
  };

  const handleDeleteOffice = (office: TenantOfficeDto) => {
    confirmDialog({
      title: "Delete Office Branch",
      message: `Permanently delete branch office "${office.name}"? All staff assignments for this office will be revoked.`,
      confirmText: "Delete Office",
      confirmClass: "btn-danger",
      onConfirm: async () => {
        try {
          await deleteOffice.mutateAsync(office.id);
          showToast(`Office "${office.name}" deleted.`, "success");
        } catch (err) {
          showToast(isApiError(err) ? err.message : "Delete failed", "danger");
        }
      },
    });
  };

  const handleSwitchToOfficeAdmin = (officeSlug: OfficeSlug) => {
    confirmDialog({
      title: "Switch to Office Admin",
      message: "Are you sure you want to switch to Office Admin?",
      confirmText: "Continue",
      confirmClass: "btn-primary",
      icon: "settings",
      showDoNotAskAgain: true,
      doNotAskAgainKey: "qrew_skip_confirm_switch_office_admin",
      onConfirm: () => {
        router.push(routes.officeAdmin(tenantSlug, officeSlug, "overview"));
      },
    });
  };

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title="Branch & Facility Offices"
        actions={
          <Button
            id="btn-create-office"
            variant="primary"
            leftIcon={<QrewIcon name="plus" />}
            onClick={handleOpenCreate}
          >
            Create Office
          </Button>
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
                  placeholder="Search offices, IDs, or locations..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            }
            end={
              <Badge id="offices-count-badge" variant="neutral">
                {offices.length} Office{offices.length === 1 ? "" : "s"}
              </Badge>
            }
          />

          <div id="tree-root-list">
            {filteredOffices.length === 0 ? (
              <EmptyState
                title={filter ? "No matching offices" : "No offices created yet"}
                description={
                  filter
                    ? `No offices match "${filter}"`
                    : "No offices created yet under this organization."
                }
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<QrewIcon name="plus" />}
                    onClick={handleOpenCreate}
                  >
                    Create Office
                  </Button>
                }
              />
            ) : (
              <Stack direction="vertical" gap="2-5">
                <div className={styles.listHeader}>
                  <div>Office</div>
                  <div>Location</div>
                  <div>Staff</div>
                  <div>Status</div>
                  <div className={styles.headerActions}>Actions</div>
                </div>

                {filteredOffices.map((off) => {
                  const officeSlug = off.slug as OfficeSlug;
                  return (
                    <div className={styles.officeRow} key={off.id}>
                      <div className={styles.colIdentity}>
                        <div className={styles.officeIconWrap} aria-hidden="true">
                          <QrewIcon name="building2" />
                        </div>
                        <div className={styles.titleWrap}>
                          <Link
                            href={routes.office(tenantSlug, officeSlug, "overview")}
                            className={styles.officeNameLink}
                            title="Open Branch Facility Workspace"
                          >
                            {off.name}
                          </Link>
                          <span className={styles.idBadge} title="Branch Office Identifier">
                            {off.id}
                          </span>
                        </div>
                      </div>

                      <div className={styles.colMeta}>
                        <span className={styles.metaIcon}>
                          <QrewIcon name="mapPin" />
                        </span>
                        <span
                          className={styles.metaText}
                          title={off.location || "Location Not Specified"}
                        >
                          {off.location || "Location Not Specified"}
                        </span>
                      </div>

                      <div className={styles.colMeta}>
                        <span className={styles.metaIcon}>
                          <QrewIcon name="users" />
                        </span>
                        <span>
                          {off.staffCount} staff member{off.staffCount === 1 ? "" : "s"}
                        </span>
                      </div>

                      <div className={styles.colStatus}>
                        <StatusBadge status={formatLifecycleLabel(off.lifecycleStatus)} />
                      </div>

                      <div className={styles.colActions}>
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          title="Edit Office Details"
                          aria-label={`Edit ${off.name}`}
                          onClick={() => handleOpenEdit(off)}
                        >
                          <QrewIcon name="edit" />
                        </Button>

                        <DropdownMenu
                          align="right"
                          trigger={
                            <Button
                              variant="ghost"
                              size="sm"
                              iconOnly
                              title="More Office Actions"
                              aria-label={`More actions for ${off.name}`}
                            >
                              <QrewIcon name="moreHorizontal" />
                            </Button>
                          }
                          items={[
                            {
                              id: "open-hub",
                              label: "Open Branch Hub",
                              icon: <QrewIcon name="building" />,
                              onSelect: () =>
                                router.push(routes.office(tenantSlug, officeSlug, "overview")),
                            },
                            {
                              id: "office-admin",
                              label: "Office Admin",
                              icon: <QrewIcon name="shield" />,
                              onSelect: () => handleSwitchToOfficeAdmin(officeSlug),
                            },
                            {
                              id: "configure",
                              label: "Configure Facility Specs",
                              icon: <QrewIcon name="settings" />,
                              onSelect: () =>
                                router.push(routes.officeConfig(tenantSlug, officeSlug, "overview")),
                            },
                            {
                              id: "edit",
                              label: "Edit Office Details",
                              icon: <QrewIcon name="edit" />,
                              onSelect: () => handleOpenEdit(off),
                            },
                            {
                              id: "toggle-status",
                              label:
                                off.lifecycleStatus === "active"
                                  ? "Suspend Office"
                                  : "Activate Office",
                              icon: <QrewIcon name="power" />,
                              onSelect: () => handleToggleStatus(off),
                            },
                            { type: "separator", id: "sep-delete" },
                            {
                              id: "delete",
                              label: "Delete Office Branch",
                              icon: <QrewIcon name="trash" />,
                              danger: true,
                              onSelect: () => handleDeleteOffice(off),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </Stack>
            )}
          </div>
        </Stack>
      </Section>
    </Stack>
  );
}
