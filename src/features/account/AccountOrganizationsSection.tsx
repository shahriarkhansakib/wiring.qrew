"use client";

import React from "react";
import Link from "next/link";
import { isApiError } from "@/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  QrewIcon,
  SegmentedPills,
  Skeleton,
  Stack,
  StatusBadge,
} from "@/components/ui";
import type { OfficeWithRoleDto, TenantWithRoleDto } from "@/contracts";
import type { LandingViewMode } from "@/lib/landing";
import { officeHomePath } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import { asTenantSlug } from "./account-helpers";
import styles from "./AccountHub.module.css";
import { useTerms } from "@/lib/terms";

const VIEW_MODE_OPTIONS = [
  { id: "cards", label: "Cards" },
  { id: "list", label: "List" },
];

interface AccountOrganizationsSectionProps {
  tenants: readonly TenantWithRoleDto[];
  filteredTenants: readonly TenantWithRoleDto[];
  offices?: readonly OfficeWithRoleDto[];
  officesLoading?: boolean;
  viewMode?: LandingViewMode;
  onViewModeChange?: (mode: LandingViewMode) => void;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  onRetry: () => void;
  showToolbar: boolean;
  canCreateTenant: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  onOpenCreate: () => void;
  onOpenMonitoring: (tenant: TenantWithRoleDto) => void;
}

function OrganizationsSkeleton() {
  return (
    <Stack gap="2-5" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading organizations…</span>
      {[0, 1, 2].map((row) => (
        <div key={row} className={styles.orgRow} aria-hidden="true">
          <div className={styles.orgInfo}>
            <Skeleton width="45%" />
            <Skeleton width="35%" />
          </div>
          <div className={styles.orgActions}>
            <Skeleton width="var(--space-16)" height="var(--control-h-sm)" />
            <Skeleton width="var(--space-16)" height="var(--control-h-sm)" />
          </div>
        </div>
      ))}
    </Stack>
  );
}

export function AccountOrganizationsSection({
  tenants,
  filteredTenants,
  offices = [],
  officesLoading = false,
  viewMode = "cards",
  onViewModeChange,
  isLoading,
  isFetching,
  error,
  onRetry,
  showToolbar,
  canCreateTenant,
  search,
  onSearchChange,
  onOpenCreate,
  onOpenMonitoring,
}: AccountOrganizationsSectionProps) {
  const terms = useTerms();
  const count = showToolbar ? filteredTenants.length : tenants.length;
  const normalizedSearch = showToolbar ? search.trim().toLowerCase() : "";
  const visibleOffices = normalizedSearch
    ? offices.filter(
        (office) =>
          office.name.toLowerCase().includes(normalizedSearch) ||
          office.slug.toLowerCase().includes(normalizedSearch) ||
          office.tenantName.toLowerCase().includes(normalizedSearch) ||
          office.tenantSlug.toLowerCase().includes(normalizedSearch),
      )
    : offices;

  const renderBody = () => {
    if (isLoading) return <OrganizationsSkeleton />;

    if (error) {
      if (isApiError(error) && error.isForbidden) {
        return (
          <Alert
            variant="warning"
            title="You don't have access to organizations"
            description={error.message}
          />
        );
      }
      return (
        <Alert
          variant="danger"
          title="Couldn't load organizations"
          description={error.message}
          action={
            <Button variant="secondary" size="sm" onClick={onRetry} loading={isFetching}>
              Retry
            </Button>
          }
        />
      );
    }

    if (tenants.length === 0) {
      return (
        <EmptyState
          variant="dashed"
          icon="building2"
          title="No organizations yet"
          description={
            canCreateTenant
              ? `Create your first ${terms.tenant} organization to launch its dedicated /t/<slug> portal.`
              : `No ${terms.tenant} organizations are assigned to this account yet.`
          }
          action={
            showToolbar && canCreateTenant ? (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<QrewIcon name="plus" size={14} />}
                onClick={onOpenCreate}
              >
                Create {terms.tenant}
              </Button>
            ) : undefined
          }
        />
      );
    }

    if (filteredTenants.length === 0) {
      return (
        <EmptyState
          icon="search"
          title="No matching organizations"
          description="Try a different organization name or slug filter."
          action={
            <Button variant="secondary" size="sm" onClick={() => onSearchChange("")}>
              Clear search
            </Button>
          }
        />
      );
    }

    const renderTenants = () => {
      if (viewMode === "cards") {
        return (
          <div className={styles.orgCardGrid}>
            {filteredTenants.map((org) => (
              <div key={org.id} className={styles.orgCard}>
                <div className={styles.orgInfo}>
                  <div className={styles.orgTitleRow}>
                    <strong className={styles.orgName}>{org.name}</strong>
                    <Badge variant="accent">{org.roleKey}</Badge>
                    <StatusBadge status={org.status} />
                  </div>
                  <div className={styles.orgMetaRow}>
                    <span>Sub-platform:</span>
                    <code className={styles.slugBadge}>/t/{org.slug}</code>
                  </div>
                </div>

                <div className={styles.orgCardActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<QrewIcon name="activity" size={14} />}
                    onClick={() => onOpenMonitoring(org)}
                  >
                    Monitoring
                  </Button>
                  <Link href={routes.tenantPortal(asTenantSlug(org.slug))} className={styles.primaryLink}>
                    <span>Open workspace</span>
                    <QrewIcon name="externalLink" size={13} />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        );
      }

      return (
        <Stack gap="2-5">
          {filteredTenants.map((org) => (
            <div key={org.id} className={styles.orgRow}>
              <div className={styles.orgInfo}>
                <div className={styles.orgTitleRow}>
                  <strong className={styles.orgName}>{org.name}</strong>
                  <Badge variant="accent">{org.roleKey}</Badge>
                  <StatusBadge status={org.status} />
                </div>
                <div className={styles.orgMetaRow}>
                  <span>Sub-platform:</span>
                  <code className={styles.slugBadge}>/t/{org.slug}</code>
                </div>
              </div>

              <div className={styles.orgActions}>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<QrewIcon name="activity" size={14} />}
                  onClick={() => onOpenMonitoring(org)}
                >
                  Monitoring
                </Button>
                <Link href={routes.tenantPortal(asTenantSlug(org.slug))} className={styles.primaryLink}>
                  <span>Open workspace</span>
                  <QrewIcon name="externalLink" size={13} />
                </Link>
              </div>
            </div>
          ))}
        </Stack>
      );
    };

    const renderOffices = () => {
      if (officesLoading && visibleOffices.length === 0) return null;
      if (visibleOffices.length === 0) return null;

      return (
        <div className={styles.officesSubSection}>
          <h3 className={styles.subSectionTitle}>
            Your {terms.Offices} ({visibleOffices.length})
          </h3>
          {viewMode === "cards" ? (
            <div className={styles.orgCardGrid}>
              {visibleOffices.map((office) => (
                <div key={office.id} className={styles.orgCard}>
                  <div className={styles.orgInfo}>
                    <div className={styles.orgTitleRow}>
                      <strong className={styles.orgName}>{office.name}</strong>
                      <Badge variant="neutral">{office.effectiveRoleName}</Badge>
                    </div>
                    <div className={styles.orgMetaRow}>
                      <span>{office.tenantName}</span>
                      <code className={styles.slugBadge}>/{office.tenantSlug}/{office.slug}</code>
                    </div>
                  </div>
                  <div className={styles.orgCardActions}>
                    <Link
                      href={officeHomePath(office.tenantSlug, office)}
                      className={styles.secondaryLink}
                    >
                      <span>Open {terms.office}</span>
                      <QrewIcon name="externalLink" size={13} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Stack gap="2-5">
              {visibleOffices.map((office) => (
                <div key={office.id} className={styles.orgRow}>
                  <div className={styles.orgInfo}>
                    <div className={styles.orgTitleRow}>
                      <strong className={styles.orgName}>{office.name}</strong>
                      <Badge variant="neutral">{office.effectiveRoleName}</Badge>
                    </div>
                    <div className={styles.orgMetaRow}>
                      <span>{office.tenantName}</span>
                      <code className={styles.slugBadge}>/{office.tenantSlug}/{office.slug}</code>
                    </div>
                  </div>
                  <div className={styles.orgActions}>
                    <Link
                      href={officeHomePath(office.tenantSlug, office)}
                      className={styles.secondaryLink}
                    >
                      <span>Open {terms.office}</span>
                      <QrewIcon name="externalLink" size={13} />
                    </Link>
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </div>
      );
    };

    return (
      <Stack gap="4">
        {renderTenants()}
        {renderOffices()}
      </Stack>
    );
  };

  return (
    <Card>
      <CardHeader className={styles.cardHeaderSplit}>
        <div className={styles.panelHeading}>
          <span className={styles.panelIcon} aria-hidden="true">
            <QrewIcon name="building2" size={16} />
          </span>
          <CardTitle>Your {terms.Tenants} ({count})</CardTitle>
        </div>

        <div className={styles.toolbarControls}>
          {onViewModeChange ? (
            <SegmentedPills
              id="account-orgs-view-mode"
              options={VIEW_MODE_OPTIONS}
              activeId={viewMode}
              onChange={(id) => onViewModeChange(id === "list" ? "list" : "cards")}
              ariaLabel="Display mode"
            />
          ) : null}
          {showToolbar ? (
            <>
              <Input
                type="search"
                size="sm"
                aria-label="Filter organizations"
                placeholder="Filter organizations..."
                leftIcon={<QrewIcon name="search" size={14} />}
                containerClassName={styles.searchField}
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
              />
              {canCreateTenant ? (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={<QrewIcon name="plus" size={14} />}
                  onClick={onOpenCreate}
                >
                  Create {terms.tenant}
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </CardHeader>

      <CardContent>{renderBody()}</CardContent>
    </Card>
  );
}
