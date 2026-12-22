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
import type { OfficeDto } from "@/contracts";
import { hasOfficeAccess } from "@/lib/access";
import { evaluateRoutePolicy, getRoutePolicy } from "@/lib/route-policies";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { formatTermCount, useTerms } from "@/lib/terms";
import { OfficeListHeader, OfficeOwnerCell } from "./OfficeOwnerCell";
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
  const officeConfigPolicy = useMemo(() => getRoutePolicy("office-config", "overview"), []);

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
        <PageHeader title={`Facility ${t.Offices}`} />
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
        <PageHeader title={`Facility ${t.Offices}`} />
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

  return (
    <Stack direction="vertical" gap="5">
      <PageHeader
        title={`Facility ${t.Offices}`}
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
                  placeholder={`Search ${t.offices}, slugs, or IDs...`}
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
              <Stack direction="vertical" gap="2-5">
                <OfficeListHeader />

                {filteredOffices.map((off) => {
                  const officeSlug = off.slug as OfficeSlug;
                  const canConfigureOffice = evaluateRoutePolicy(officeConfigPolicy, snapshot, {
                    tenantId,
                    officeId: off.id,
                  }).allowed;
                  // Office pages open for the people assigned there, never for a tenant role alone.
                  const belongs = hasOfficeAccess(snapshot, off.id);
                  const menuItems = [
                    ...(belongs
                      ? [
                          {
                            id: "open-hub",
                            label: `Open ${t.Office} Hub`,
                            icon: <QrewIcon name="building" />,
                            onSelect: () =>
                              router.push(routes.office(brandedTenantSlug, officeSlug)),
                          },
                          {
                            id: "office-admin",
                            label: `${t.Office} Admin`,
                            icon: <QrewIcon name="shield" />,
                            onSelect: () => handleSwitchToOfficeAdmin(officeSlug),
                          },
                        ]
                      : []),
                    ...(canConfigureOffice
                      ? [
                          {
                            id: "configure",
                            label: "Configure Facility Specs",
                            icon: <QrewIcon name="settings" />,
                            onSelect: () =>
                              router.push(
                                routes.officeConfig(brandedTenantSlug, officeSlug, "overview")
                              ),
                          },
                        ]
                      : []),
                    ...(canUpdateOffice
                      ? [
                          {
                            id: "edit",
                            label: `Edit ${t.Office} Details`,
                            icon: <QrewIcon name="edit" />,
                            onSelect: () => handleOpenEdit(off),
                          },
                        ]
                      : []),
                    ...(canArchiveOffice
                      ? [
                          {
                            id: "toggle-status",
                            label:
                              off.status === "active"
                                ? `Archive ${t.Office}`
                                : `Activate ${t.Office}`,
                            icon: <QrewIcon name="power" />,
                            onSelect: () => handleToggleStatus(off),
                          },
                        ]
                      : []),
                  ];

                  return (
                    <div className={styles.officeRow} key={off.id}>
                      <div className={styles.colIdentity}>
                        <div className={styles.officeIconWrap} aria-hidden="true">
                          <QrewIcon name="building2" />
                        </div>
                        <div className={styles.titleWrap}>
                          {belongs ? (
                            <Link
                              href={routes.office(brandedTenantSlug, officeSlug)}
                              className={styles.officeNameLink}
                              title={`Open ${t.Office} Facility Workspace`}
                            >
                              {off.name}
                            </Link>
                          ) : (
                            <span
                              className={styles.officeNameLink}
                              title={`You are not assigned to this ${t.office}`}
                            >
                              {off.name}
                            </span>
                          )}
                          <span className={styles.idBadge} title={`${t.Office} Identifier`}>
                            {off.id}
                          </span>
                        </div>
                      </div>

                      <OfficeOwnerCell tenantId={tenantId} office={off} canAssign={canAssignOwner} />

                      <div className={styles.colMeta}>
                        <span className={styles.metaText}>{off.slug}</span>
                      </div>

                      <div className={styles.colMeta}>
                        <span>{formatIsoDate(off.createdAt)}</span>
                      </div>

                      <div className={styles.colStatus}>
                        <StatusBadge status={formatLifecycleLabel(off.status)} />
                      </div>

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

                        <DropdownMenu
                          align="right"
                          trigger={
                            <Button
                              variant="ghost"
                              size="sm"
                              iconOnly
                              title={`More ${t.Office} Actions`}
                              aria-label={`More actions for ${off.name}`}
                            >
                              <QrewIcon name="moreHorizontal" />
                            </Button>
                          }
                          items={menuItems}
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
