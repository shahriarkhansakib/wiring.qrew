"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  isApiError,
  useTenantOffices,
  useTenants,
  type ApiError,
} from "@/api";
import type { PlatformTenantListItemDto, PlatformTenantOfficeDto } from "@/contracts";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { Alert, Button, Skeleton } from "@/components/ui";
import { routes } from "@/lib/routes";
import { useLegacyTenantActions } from "./legacy-tenant-actions";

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

function TenantListSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="tree-root-list">
      <span className="sr-only">Loading tenants…</span>
      {[0, 1, 2].map((row) => (
        <div className="tree-tenant-card" key={row} aria-hidden="true">
          <div className="tree-tenant-row">
            <div className="tree-col-identity">
              <Skeleton variant="circle" width="var(--icon-lg)" height="var(--icon-lg)" />
              <div className="tree-title-group" style={{ flex: 1 }}>
                <Skeleton width="60%" />
                <Skeleton width="40%" />
              </div>
            </div>
            <div className="tree-col-detail">
              <Skeleton width="70%" />
            </div>
            <div className="tree-col-stats">
              <Skeleton width="80%" />
            </div>
            <div className="tree-col-status">
              <Skeleton width="var(--space-16)" />
            </div>
            <div className="tree-col-date">
              <Skeleton width="var(--space-16)" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Error state of a query: forbidden (403) has no Retry; anything else does. */
function QueryErrorAlert({
  error,
  resource,
  onRetry,
  retrying,
}: {
  error: ApiError | Error;
  resource: "tenants" | "offices";
  onRetry: () => void;
  retrying: boolean;
}) {
  if (isApiError(error) && error.isForbidden) {
    return (
      <Alert
        variant="warning"
        title={`You don't have access to ${resource}`}
        description="Viewing them needs the platform:tenants:read permission. Ask a platform owner to grant it."
      />
    );
  }
  return (
    <Alert
      variant="danger"
      title={`Couldn't load ${resource}`}
      description={error.message}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
          Retry
        </Button>
      }
    />
  );
}

export function PlatformTenantsView() {
  const tenantsQuery = useTenants();
  const actions = useLegacyTenantActions();

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [collapsedTenants, setCollapsedTenants] = useState<Set<string>>(() => new Set());

  const allTenants = useMemo<PlatformTenantListItemDto[]>(
    () => tenantsQuery.data ?? [],
    [tenantsQuery.data]
  );
  const tenantIds = useMemo(() => allTenants.map((t) => t.id), [allTenants]);
  const offices = useTenantOffices(tenantIds);

  const suspendedCount = allTenants.filter((t) => t.lifecycleStatus === "suspended").length;
  const totalOfficesCount = allTenants.reduce((sum, t) => sum + t.officeCount, 0);

  const filter = searchTerm.toLowerCase().trim();

  const filteredTenants = useMemo(() => {
    return allTenants.filter((t) => {
      const tenantOffices = offices[t.id]?.data ?? [];
      const matchesSearch =
        !filter ||
        t.name.toLowerCase().includes(filter) ||
        t.id.toLowerCase().includes(filter) ||
        t.ownerName.toLowerCase().includes(filter) ||
        tenantOffices.some((o) => matchesOffice(o, filter));
      const matchesStatus =
        statusFilter === "All"
          ? t.lifecycleStatus !== "suspended"
          : t.lifecycleStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [allTenants, offices, filter, statusFilter]);

  const toggleTenant = (tenantId: string) => {
    setCollapsedTenants((prev) => {
      const next = new Set(prev);
      if (next.has(tenantId)) next.delete(tenantId);
      else next.add(tenantId);
      return next;
    });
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
          <span className="tenant-list-empty-title">No tenant organizations yet</span>
          <span className="tenant-list-empty-desc">
            Create the first tenant to start delivering its workspace.
          </span>
          <Button
            size="sm"
            leftIcon={<QrewIcon name="plus" />}
            onClick={actions.openCreateTenant}
          >
            Create Tenant
          </Button>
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
          <div
            style={{
              padding: "32px 24px",
              background: "var(--bg-surface)",
              border: "1px dashed var(--border-default)",
              borderRadius: "var(--radius-md)",
              textAlign: "center",
            }}
          >
            <span style={{ color: "var(--text-muted)", fontSize: "13.5px" }}>
              {filter ? `No organizations match "${filter}"` : "No tenant organizations found."}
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
        <div
          style={{
            padding: "14px 18px",
            background: "var(--bg-surface)",
            border: "1px dashed var(--border-default)",
            borderRadius: "var(--radius-sm)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ color: "var(--text-muted)", fontSize: "12.5px" }}>
            {filter
              ? `No offices match "${filter}"`
              : "No offices created yet under this organization."}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm create-office-tenant-btn"
            onClick={(e) => {
              e.stopPropagation();
              actions.openCreateOffice(t);
            }}
          >
            <QrewIcon name="plus" /> Add Office
          </button>
        </div>
      );
    }

    return filteredOffices.map((off) => {
      const configHref = actions.officeConfigHref(t.id, off.id);
      return (
        <div className="tree-office-item" key={off.id}>
          <div className="tree-col-identity">
            <span className="tree-branch-connector" aria-hidden="true" />
            <div className="tree-office-icon-wrap" aria-hidden="true" title="Facility Branch">
              <QrewIcon name="building2" />
            </div>
            <div className="tree-title-group">
              <span className="tree-entity-name tree-office-text" title="Branch Facility">
                {off.name}
              </span>
              <span className="tree-id-badge" title={`Branch Office Identifier: ${off.id}`}>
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
            <span className="tree-meta-pill" title="Deployed Staff Members">
              <span className="tree-meta-icon">
                <QrewIcon name="users" />
              </span>
              <span>
                {off.staffCount} staff member{off.staffCount === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          <div className="tree-col-status">
            <StatusBadge status={statusLabel(off.lifecycleStatus)} />
          </div>

          <div className="tree-col-date" title="Office Created Date">
            <span>Est. {datePart(off.createdAt)}</span>
          </div>

          <div className="tree-col-actions" onClick={(e) => e.stopPropagation()}>
            {configHref ? (
              <Link
                href={configHref}
                className="action-icon-btn office-config-btn"
                title="Office Config"
                aria-label="Office Config"
              >
                <QrewIcon name="settings" />
              </Link>
            ) : (
              <button
                type="button"
                className="action-icon-btn office-config-btn"
                title="Office Config is unavailable for this office"
                aria-label="Office Config unavailable"
                disabled
              >
                <QrewIcon name="settings" />
              </button>
            )}
          </div>
        </div>
      );
    });
  };

  const renderTenant = (t: PlatformTenantListItemDto) => {
    const isTenantExpanded = filter ? true : !collapsedTenants.has(t.id);

    return (
      <div className="tree-tenant-card" key={t.id} data-tenant-id={t.id}>
        <div
          className={`tree-tenant-row${isTenantExpanded ? " expanded" : ""}`}
          aria-expanded={isTenantExpanded}
          aria-label={`Tenant Organization ${t.name}`}
          onClick={(e) => {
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
            <button
              type="button"
              className="tree-folder-toggle-btn"
              title={isTenantExpanded ? "Click to collapse offices" : "Click to expand offices"}
              aria-label={isTenantExpanded ? "Collapse offices" : "Expand offices"}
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
            </button>
            <div className="tree-title-group">
              <span className="tree-entity-name tree-tenant-text" title={t.name}>
                {t.name}
              </span>
              <span className="tree-id-badge" title={`Tenant Organization Identifier: ${t.id}`}>
                {t.id}
              </span>
            </div>
          </div>

          <div className="tree-col-detail">
            <span className="tree-meta-icon">
              <QrewIcon name="users" />
            </span>
            <span className="tree-meta-label">Owner:</span>
            <button
              type="button"
              className="tree-owner-link"
              title={`View profile details of ${t.ownerName || "the owner"}`}
              onClick={(e) => {
                e.stopPropagation();
                actions.openOwnerProfile(t);
              }}
            >
              {t.ownerName || "Not assigned"}
            </button>
          </div>

          <div className="tree-col-stats">
            <span className="tree-meta-pill" title="Total Offices">
              <span className="tree-meta-icon">
                <QrewIcon name="building" />
              </span>
              <span>
                {t.officeCount} office{t.officeCount === 1 ? "" : "s"}
              </span>
            </span>
            <span className="tree-meta-pill" title="Total Members">
              <span className="tree-meta-icon">
                <QrewIcon name="users" />
              </span>
              <span>
                {t.memberCount} member{t.memberCount === 1 ? "" : "s"}
              </span>
            </span>
          </div>

          <div className="tree-col-status">
            <StatusBadge status={statusLabel(t.lifecycleStatus)} />
          </div>

          <div className="tree-col-date" title="Organization Created Date">
            <span>Est. {datePart(t.createdAt)}</span>
          </div>

          <div className="tree-col-actions" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="action-icon-btn edit-tenant-btn"
              title="Edit Organization"
              aria-label="Edit Organization"
              onClick={(e) => {
                e.stopPropagation();
                actions.openEditTenant(t);
              }}
            >
              <QrewIcon name="edit" />
            </button>
            <button
              type="button"
              className="action-icon-btn warning suspend-tenant-btn"
              title="Suspend Organization"
              aria-label="Suspend Organization"
              onClick={(e) => {
                e.stopPropagation();
                actions.suspendTenant(t);
              }}
            >
              <QrewIcon name="pause" />
            </button>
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
      <div className="page-header" style={{ marginBottom: "20px" }}>
        <div className="page-title-group">
          <h1 className="page-title">All Tenants</h1>
        </div>
        <div
          className="page-actions"
          style={{ display: "flex", alignItems: "center", gap: "10px" }}
        >
          <Link
            href={routes.platform("archive")}
            className="btn btn-secondary"
            id="btn-view-archive"
            title="View Suspended & Archived Organizations"
            style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
          >
            <QrewIcon name="archive" />
            <span>Archive</span>
            {suspendedCount > 0 ? (
              <span
                className="badge badge-suspended"
                style={{ padding: "1px 6px", fontSize: "11px", lineHeight: 1.2 }}
              >
                {suspendedCount}
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            id="btn-create-tenant"
            onClick={actions.openCreateTenant}
          >
            <QrewIcon name="plus" /> Create Tenant
          </button>
        </div>
      </div>

      <div className="tree-view-wrapper">
        <div className="tree-toolbar">
          <div
            className="tree-toolbar-left"
            style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, maxWidth: "540px" }}
          >
            <div className="tree-search-wrap" style={{ flex: 1 }}>
              <span className="tree-search-icon">
                <QrewIcon name="search" />
              </span>
              <input
                type="text"
                className="tree-search-input"
                id="tenant-tree-search"
                placeholder="Search offices, IDs, or locations..."
                aria-label="Search tenants, offices, IDs or locations"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <select
              className="select-filter"
              id="tenant-tree-status-filter"
              aria-label="Filter tenants by status"
              style={{
                minWidth: "130px",
                height: "34px",
                padding: "4px 10px",
                fontSize: "12.5px",
              }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_FILTER_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="tree-toolbar-actions">
            <span
              className="tree-meta-badge"
              id="tenants-stats-badge"
              style={{
                background: "var(--bg-subtle)",
                color: "var(--text-muted)",
                border: "1px solid var(--border-default)",
                fontSize: "12px",
                padding: "5px 10px",
              }}
            >
              {filteredTenants.length} Tenant{filteredTenants.length === 1 ? "" : "s"} •{" "}
              {totalOfficesCount} Offices
            </span>
          </div>
        </div>

        {renderList()}
      </div>
    </>
  );
}
