"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  API_MODE,
  isApiError,
  useArchiveTenant,
  useTenantOffices,
  useTenants,
  useUpdatePlatformTenantStatus,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import type { PlatformTenantListItemDto, PlatformTenantOfficeDto } from "@/contracts";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { Alert, Button, ConfirmDialog, Input, Select, Skeleton } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms, formatTermCount, getTerm } from "@/lib/terms";
import { CreateOfficeModal, CreateTenantModal, EditTenantModal } from "./TenantFormModals";
import { OwnerProfileModal } from "./TenantInfoAndDeleteModals";
import { QueryErrorAlert, TenantListSkeleton } from "./PlatformTenantListStates";

/**
 * Platform → All Tenants. Reads only the API (`useTenants`, `useTenantOffices`); row actions
 * still open the old-store modals through `useLegacyTenantActions` until their own issue.
 *
 * States: loading (skeleton rows), empty (no tenants at all), error (Retry), forbidden (403,
 * no Retry), and "no match" for a search or filter with no results.
 */

const STATUS_FILTER_OPTIONS = [
  { value: "All", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "trial", label: "Trial" },
  { value: "expired", label: "Expired" },
  { value: "pending", label: "Pending" },
  { value: "suspended", label: "Suspended" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const HTTP_STATUS_FILTER_OPTIONS = [
  { value: "All", label: "All Statuses" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
] as const;

function statusLabel(status: string): string {
  return status ? status.charAt(0).toUpperCase() + status.slice(1) : status;
}

function datePart(isoTimestamp: string): string {
  return isoTimestamp.slice(0, 10);
}

function matchesOffice(office: PlatformTenantOfficeDto, filter: string): boolean {
  return (
    office.name.toLowerCase().includes(filter) ||
    office.id.toLowerCase().includes(filter) ||
    office.location.toLowerCase().includes(filter)
  );
}

export function PlatformTenantsView() {
  const router = useRouter();
  const { showToast } = useUiFeedback();
  const uiTerms = useTerms();
  const isHttpMode = API_MODE === "http";
  const canManageTenants = useCan("platform:tenants:manage", { type: "platform" }).allowed;
  const tenantsQuery = useTenants();
  const archiveMutation = useArchiveTenant();
  const updateStatusMutation = useUpdatePlatformTenantStatus();

  const [createOpen, setCreateOpen] = useState(false);
  const [editingTenant, setEditingTenant] = useState<PlatformTenantListItemDto | null>(null);
  const [profileTenant, setProfileTenant] = useState<PlatformTenantListItemDto | null>(null);
  const [creatingOfficeTenant, setCreatingOfficeTenant] =
    useState<PlatformTenantListItemDto | null>(null);
  const [suspendingTenant, setSuspendingTenant] = useState<PlatformTenantListItemDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [collapsedTenants, setCollapsedTenants] = useState<Set<string>>(() => new Set());

  const allTenants = useMemo<PlatformTenantListItemDto[]>(
    () => tenantsQuery.data ?? [],
    [tenantsQuery.data]
  );
  const tenantIds = useMemo(
    () => (isHttpMode ? [] : allTenants.map((t) => t.id)),
    [allTenants, isHttpMode]
  );
  const offices = useTenantOffices(tenantIds);

  const suspendedCount = allTenants.filter(
    (t) => (t.lifecycleStatus ?? t.status) === "suspended"
  ).length;
  const totalOfficesCount = allTenants.reduce((sum, t) => sum + t.officeCount, 0);

  const filter = searchTerm.toLowerCase().trim();

  const filteredTenants = useMemo(() => {
    return allTenants.filter((t) => {
      const tenantOffices = isHttpMode ? [] : (offices[t.id]?.data ?? []);
      const effectiveStatus = t.lifecycleStatus ?? t.status;
      const matchesSearch =
        !filter ||
        t.name.toLowerCase().includes(filter) ||
        t.slug.toLowerCase().includes(filter) ||
        t.id.toLowerCase().includes(filter) ||
        (t.ownerName ?? "").toLowerCase().includes(filter) ||
        tenantOffices.some((o) => matchesOffice(o, filter));
      const matchesStatus =
        statusFilter === "All"
          ? isHttpMode || effectiveStatus !== "suspended"
          : effectiveStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allTenants, offices, filter, statusFilter, isHttpMode]);

  const toggleTenant = (tenantId: string) => {
    setCollapsedTenants((prev) => {
      const next = new Set(prev);
      if (next.has(tenantId)) next.delete(tenantId);
      else next.add(tenantId);
      return next;
    });
  };

  const handleConfirmSuspend = async () => {
    if (!suspendingTenant) return;
    setActionError(null);
    try {
      if (isHttpMode) {
        const nextStatus = suspendingTenant.status === "suspended" ? "active" : "suspended";
        await updateStatusMutation.mutateAsync({
          tenantId: suspendingTenant.id,
          body: { status: nextStatus },
        });
        showToast(
          `Organization "${suspendingTenant.name}" ${nextStatus === "suspended" ? "suspended" : "reactivated"}.`,
          "info"
        );
        setSuspendingTenant(null);
        return;
      }
      await archiveMutation.mutateAsync({
        tenantId: suspendingTenant.id,
        body: { archived: true },
      });
      showToast(`Organization "${suspendingTenant.name}" suspended and moved to Archive.`, "info");
      setSuspendingTenant(null);
      router.push(routes.platform("archive"));
    } catch (err) {
      setActionError(isApiError(err) ? err.message : "Failed to update organization status.");
    }
  };

  const renderList = () => {
    if (tenantsQuery.isPending) {
      return <TenantListSkeleton />;
    }

    if (tenantsQuery.isError && !tenantsQuery.data) {
      return (
        <QueryErrorAlert
          error={tenantsQuery.error}
          resource="tenants"
          onRetry={() => void tenantsQuery.refetch()}
          retrying={tenantsQuery.isFetching}
        />
      );
    }

    if (allTenants.length === 0) {
      return (
        <div className="tenant-list-empty">
          <span className="tenant-list-empty-title">No {uiTerms.tenant} organizations yet</span>
          <span className="tenant-list-empty-desc">
            {isHttpMode
              ? `Customer ${uiTerms.tenants} provisioned on the platform will appear here.`
              : `Create the first ${uiTerms.tenant} to start delivering its workspace.`}
          </span>
          {!isHttpMode && canManageTenants ? (
            <Button
              size="sm"
              leftIcon={<QrewIcon name="plus" />}
              onClick={() => setCreateOpen(true)}
            >
              Create {uiTerms.Tenant}
            </Button>
          ) : null}
        </div>
      );
    }

    return (
      <div
        className="tree-root-list"
        id="tenants-tree-list"
        aria-busy={Object.values(offices).some((state) => state.isPending)}
      >
        {tenantsQuery.isError ? (
          <QueryErrorAlert
            error={tenantsQuery.error}
            resource="tenants"
            onRetry={() => void tenantsQuery.refetch()}
            retrying={tenantsQuery.isFetching}
          />
        ) : null}
        {filteredTenants.length === 0 ? (
          <div className="tenant-list-nomatch">
            <span className="tenant-list-nomatch-text">
              {filter ? `No organizations match "${filter}"` : `No ${uiTerms.tenant} organizations found.`}
            </span>
          </div>
        ) : (
          filteredTenants.map((t) => renderTenant(t))
        )}
      </div>
    );
  };

  const renderOffices = (t: PlatformTenantListItemDto) => {
    const officesState = offices[t.id];
    const tenantOffices = officesState?.data;

    if (!tenantOffices) {
      if (officesState?.error) {
        return (
          <QueryErrorAlert
            error={officesState.error}
            resource="offices"
            onRetry={officesState.refetch}
            retrying={officesState.isFetching}
          />
        );
      }
      return (
        <div className="tree-office-item" aria-hidden="true">
          <div className="tree-col-identity">
            <Skeleton width="50%" />
          </div>
        </div>
      );
    }

    const filteredOffices = filter
      ? tenantOffices.filter((o) => matchesOffice(o, filter))
      : tenantOffices;

    if (filteredOffices.length === 0) {
      return (
        <div className="tenant-offices-empty">
          <span className="tenant-offices-empty-text">
            {filter
              ? `No ${uiTerms.offices} match "${filter}"`
              : `No ${uiTerms.offices} created yet under this organization.`}
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="create-office-tenant-btn"
            leftIcon={<QrewIcon name="plus" />}
            onClick={(e) => {
              e.stopPropagation();
              setCreatingOfficeTenant(t);
            }}
          >
            Add {uiTerms.Office}
          </Button>
        </div>
      );
    }

    return filteredOffices.map((off) => {
      const configHref = routes.officeConfig(
        t.slug as TenantSlug,
        off.slug as OfficeSlug,
        "overview"
      );
      return (
        <div className="tree-office-item" key={off.id}>
          <div className="tree-col-identity">
            <span className="tree-branch-connector" aria-hidden="true" />
            <div className="tree-office-icon-wrap" aria-hidden="true" title={`Facility ${uiTerms.Office}`}>
              <QrewIcon name="building2" />
            </div>
            <div className="tree-title-group">
              <span className="tree-entity-name tree-office-text" title={`${uiTerms.Office} Facility`}>
                {off.name}
              </span>
              <span className="tree-id-badge" title={`${uiTerms.Office} Identifier: ${off.id}`}>
                {off.id}
              </span>
            </div>
          </div>

          <div className="tree-col-detail">
            <span className="tree-meta-icon">
              <QrewIcon name="mapPin" />
            </span>
            <span className="tree-meta-value" title={off.location || "Location Not Specified"}>
              {off.location || "Location Not Specified"}
            </span>
          </div>

          <div className="tree-col-stats">
            <span className="tree-meta-pill" title={`Deployed Staff ${uiTerms.Members}`}>
              <span className="tree-meta-icon">
                <QrewIcon name="users" />
              </span>
              <span>
                {off.staffCount} staff {getTerm("member", { count: off.staffCount })}
              </span>
            </span>
          </div>

          <div className="tree-col-status">
            <StatusBadge status={statusLabel(off.lifecycleStatus)} />
          </div>

          <div className="tree-col-date" title={`${uiTerms.Office} Created Date`}>
            <span>Est. {datePart(off.createdAt)}</span>
          </div>

          <div className="tree-col-actions" onClick={(e) => e.stopPropagation()}>
            {configHref ? (
              <Link
                href={configHref}
                className="action-icon-btn office-config-btn"
                title={`${uiTerms.Office} Config`}
                aria-label={`${uiTerms.Office} Config`}
              >
                <QrewIcon name="settings" />
              </Link>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                className="action-icon-btn office-config-btn"
                title={`${uiTerms.Office} Config is unavailable for this ${uiTerms.office}`}
                aria-label={`${uiTerms.Office} Config unavailable`}
                disabled
              >
                <QrewIcon name="settings" />
              </Button>
            )}
          </div>
        </div>
      );
    });
  };

  const renderTenant = (t: PlatformTenantListItemDto) => {
    const isTenantExpanded = !isHttpMode && (filter ? true : !collapsedTenants.has(t.id));
    const effectiveStatus = t.lifecycleStatus ?? t.status;

    return (
      <div className="tree-tenant-card" key={t.id} data-tenant-id={t.id}>
        <div
          className={`tree-tenant-row${isTenantExpanded ? " expanded" : ""}`}
          aria-expanded={isHttpMode ? undefined : isTenantExpanded}
          aria-label={`${uiTerms.Tenant} Organization ${t.name}`}
          onClick={(e) => {
            if (isHttpMode) return;
            if (
              (e.target as HTMLElement).closest(
                "button, a, input, select, .tree-col-actions, .tree-owner-link, .tree-tenant-link"
              )
            ) {
              return;
            }
            toggleTenant(t.id);
          }}
        >
          <div className="tree-col-identity">
            {!isHttpMode ? (
              <Button
                variant="ghost"
                className="tree-folder-toggle-btn"
                title={isTenantExpanded ? `Click to collapse ${uiTerms.offices}` : `Click to expand ${uiTerms.offices}`}
                aria-label={isTenantExpanded ? `Collapse ${uiTerms.offices}` : `Expand ${uiTerms.offices}`}
                aria-expanded={isTenantExpanded}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleTenant(t.id);
                }}
              >
                <span className="tree-chevron" aria-hidden="true">
                  <QrewIcon name="chevronRight" />
                </span>
                <span className="tree-folder-icon" aria-hidden="true">
                  <QrewIcon name={isTenantExpanded ? "folderOpen" : "folderClosed"} />
                </span>
              </Button>
            ) : null}
            <div className="tree-title-group">
              <span className="tree-entity-name tree-tenant-text" title={t.name}>
                {t.name}
              </span>
              <span className="tree-id-badge" title={`${uiTerms.Tenant} Organization Identifier: ${t.id}`}>
                {isHttpMode ? `/t/${t.slug}` : t.id}
              </span>
            </div>
          </div>

          {!isHttpMode ? (
            <div className="tree-col-detail">
              <span className="tree-meta-icon">
                <QrewIcon name="users" />
              </span>
              <span className="tree-meta-label">Owner:</span>
              <Button
                variant="ghost"
                className="tree-owner-link"
                title={`View profile details of ${t.ownerName || "the owner"}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setProfileTenant(t);
                }}
              >
                {t.ownerName || "Not assigned"}
              </Button>
            </div>
          ) : null}

          <div className="tree-col-stats">
            <span className="tree-meta-pill" title={`Total ${uiTerms.Offices}`}>
              <span className="tree-meta-icon">
                <QrewIcon name="building" />
              </span>
              <span>
                {formatTermCount(t.officeCount, "office")}
              </span>
            </span>
            <span className="tree-meta-pill" title={`Total ${uiTerms.Members}`}>
              <span className="tree-meta-icon">
                <QrewIcon name="users" />
              </span>
              <span>
                {formatTermCount(t.memberCount, "member")}
              </span>
            </span>
          </div>

          <div className="tree-col-status">
            <StatusBadge status={statusLabel(effectiveStatus)} />
          </div>

          <div className="tree-col-date" title="Organization Created Date">
            <span>Est. {datePart(t.createdAt)}</span>
          </div>

          <div className="tree-col-actions" onClick={(e) => e.stopPropagation()}>
            {!isHttpMode && canManageTenants ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                className="action-icon-btn edit-tenant-btn"
                title="Edit Organization"
                aria-label="Edit Organization"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingTenant(t);
                }}
              >
                <QrewIcon name="edit" />
              </Button>
            ) : null}
            {canManageTenants ? (
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                className="action-icon-btn warning suspend-tenant-btn"
                title={
                  isHttpMode && t.status === "suspended"
                    ? "Reactivate Organization"
                    : "Suspend Organization"
                }
                aria-label={
                  isHttpMode && t.status === "suspended"
                    ? "Reactivate Organization"
                    : "Suspend Organization"
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setSuspendingTenant(t);
                }}
              >
                <QrewIcon name={isHttpMode && t.status === "suspended" ? "play" : "pause"} />
              </Button>
            ) : null}
          </div>
        </div>

        {isTenantExpanded ? (
          <div className="tree-branch-container nested-offices-branch">{renderOffices(t)}</div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <div className="page-header tenant-page-header">
        <div className="page-title-group">
          <h1 className="page-title">All {uiTerms.Tenants}</h1>
        </div>
        {!isHttpMode ? (
          <div className="page-actions tenant-page-actions">
            <Link
              href={routes.platform("archive")}
              className="btn btn-secondary tenant-archive-link"
              id="btn-view-archive"
              title="View Suspended & Archived Organizations"
            >
              <QrewIcon name="archive" />
              <span>Archive</span>
              {suspendedCount > 0 ? (
                <span className="badge badge-suspended tenant-archive-count">
                  {suspendedCount}
                </span>
              ) : null}
            </Link>
            {canManageTenants ? (
              <Button
                id="btn-create-tenant"
                leftIcon={<QrewIcon name="plus" />}
                onClick={() => setCreateOpen(true)}
              >
                Create {uiTerms.Tenant}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {actionError ? (
        <Alert variant="danger" title="Action failed" description={actionError} />
      ) : null}

      <div className="tree-view-wrapper">
        <div className="tree-toolbar">
          <div className="tree-toolbar-left tenant-toolbar-left">
            <Input
              type="search"
              size="sm"
              id="tenant-tree-search"
              containerClassName="tenant-toolbar-search"
              leftIcon={<QrewIcon name="search" />}
              placeholder={
                isHttpMode
                  ? `Search ${uiTerms.tenants}, slugs, or IDs...`
                  : `Search ${uiTerms.offices}, IDs, or locations...`
              }
              aria-label={
                isHttpMode
                  ? `Search ${uiTerms.tenants}, slugs, or IDs`
                  : `Search ${uiTerms.tenants}, ${uiTerms.offices}, IDs or locations`
              }
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <Select
              size="sm"
              id="tenant-tree-status-filter"
              containerClassName="tenant-toolbar-filter"
              aria-label={`Filter ${uiTerms.tenants} by status`}
              options={
                isHttpMode ? [...HTTP_STATUS_FILTER_OPTIONS] : [...STATUS_FILTER_OPTIONS]
              }
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>

          <div className="tree-toolbar-actions">
            <span className="tree-meta-badge tenant-stats-badge" id="tenants-stats-badge">
              {formatTermCount(filteredTenants.length, "tenant", { capitalize: true })} •{" "}
              {totalOfficesCount} {uiTerms.Offices}
            </span>
          </div>
        </div>

        {renderList()}
      </div>

      {createOpen ? (
        <CreateTenantModal open={createOpen} onClose={() => setCreateOpen(false)} />
      ) : null}

      {editingTenant ? (
        <EditTenantModal tenant={editingTenant} onClose={() => setEditingTenant(null)} />
      ) : null}

      {profileTenant ? (
        <OwnerProfileModal tenant={profileTenant} onClose={() => setProfileTenant(null)} />
      ) : null}

      {creatingOfficeTenant ? (
        <CreateOfficeModal
          tenant={creatingOfficeTenant}
          onClose={() => setCreatingOfficeTenant(null)}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(suspendingTenant)}
        onClose={() => setSuspendingTenant(null)}
        title={
          isHttpMode && suspendingTenant?.status === "suspended"
            ? "Reactivate Organization"
            : "Suspend Organization"
        }
        description={
          suspendingTenant
            ? isHttpMode
              ? suspendingTenant.status === "suspended"
                ? `Reactivate organization "${suspendingTenant.name}"?`
                : `Suspend organization "${suspendingTenant.name}"? Suspended ${uiTerms.tenants} cannot access operational workspaces.`
              : `Are you sure you want to suspend organization "${suspendingTenant.name}"? Suspended organizations are moved to the Archive and cannot access operational workspaces.`
            : ""
        }
        confirmLabel={
          isHttpMode
            ? suspendingTenant?.status === "suspended"
              ? "Reactivate"
              : "Suspend"
            : "Suspend & Move to Archive"
        }
        variant={isHttpMode && suspendingTenant?.status === "suspended" ? "default" : "danger"}
        loading={archiveMutation.isPending || updateStatusMutation.isPending}
        onConfirm={handleConfirmSuspend}
      />
    </>
  );
}
