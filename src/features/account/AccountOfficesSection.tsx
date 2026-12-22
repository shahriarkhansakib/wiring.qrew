"use client";

import React, { useMemo } from "react";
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
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { OfficeWithRoleDto, TenantWithRoleDto } from "@/contracts";
import type { LandingViewMode } from "@/lib/landing";
import { isAssignedOffice, officeHomePath } from "@/lib/member-landing";
import { useTerms } from "@/lib/terms";
import { groupOfficesByTenant } from "./account-helpers";
import styles from "./AccountHub.module.css";

export interface TenantOfficeQueryState {
  tenantId: string;
  data?: OfficeWithRoleDto[];
  isPending: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
}

interface AccountOfficesSectionProps {
  tenants: readonly TenantWithRoleDto[];
  tenantsLoading: boolean;
  tenantsError: Error | null;
  tenantsFetching: boolean;
  onRetryTenants: () => void;
  officeStates: readonly TenantOfficeQueryState[];
  viewMode: LandingViewMode;
}

function OfficesSkeleton({ label }: { label: string }) {
  return (
    <Stack gap="2-5" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading {label}…</span>
      {[0, 1].map((row) => (
        <div key={row} className={styles.orgRow} aria-hidden="true">
          <div className={styles.orgInfo}>
            <Skeleton width="40%" />
            <Skeleton width="30%" />
          </div>
          <div className={styles.orgActions}>
            <Skeleton width="var(--space-16)" height="var(--control-h-sm)" />
          </div>
        </div>
      ))}
    </Stack>
  );
}

export function AccountOfficesSection({
  tenants,
  tenantsLoading,
  tenantsError,
  tenantsFetching,
  onRetryTenants,
  officeStates,
  viewMode,
}: AccountOfficesSectionProps) {
  const terms = useTerms();

  const stateByTenantId = useMemo(
    () => new Map(officeStates.map((state) => [state.tenantId, state])),
    [officeStates],
  );

  const allOffices = useMemo(
    () => officeStates.flatMap((state) => state.data ?? []),
    [officeStates],
  );

  const groups = useMemo(
    () => groupOfficesByTenant(tenants, allOffices),
    [tenants, allOffices],
  );

  const totalOfficeCount = useMemo(
    () => groups.reduce((sum, group) => sum + group.offices.length, 0),
    [groups],
  );

  const failedStates = officeStates.filter((state) => Boolean(state.error));
  const anyOfficeFetching = officeStates.some((state) => state.isFetching);
  const allOfficesPending =
    officeStates.length > 0 && officeStates.every((state) => state.isPending);

  const renderBody = () => {
    if (tenantsLoading || allOfficesPending) {
      return <OfficesSkeleton label={terms.offices} />;
    }

    if (tenantsError) {
      if (isApiError(tenantsError) && tenantsError.isForbidden) {
        return (
          <Alert
            variant="warning"
            title={`You don't have access to ${terms.offices}`}
            description={tenantsError.message}
          />
        );
      }
      return (
        <Alert
          variant="danger"
          title={`Couldn't load ${terms.offices}`}
          description={tenantsError.message}
          action={
            <Button variant="secondary" size="sm" onClick={onRetryTenants} loading={tenantsFetching}>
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
          icon="building"
          title={`You are not a ${terms.member} of any ${terms.tenant} yet`}
          description={`When you are assigned to an ${terms.office}, it will appear here grouped under its ${terms.tenant}.`}
        />
      );
    }

    return (
      <Stack gap="4">
        {failedStates.length > 0 ? (
          <Alert
            variant="danger"
            title={`Couldn't load some ${terms.offices}`}
            description={failedStates[0]?.error?.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => failedStates.forEach((state) => state.refetch())}
                loading={anyOfficeFetching}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        {groups.map((group) => {
          const queryState = stateByTenantId.get(group.tenantId);

          return (
            <div key={group.tenantId} className={styles.officeGroup}>
              <div className={styles.officeGroupHeader}>
                <h3 className={styles.officeGroupTitle} title={group.tenantName}>
                  {group.tenantName}
                </h3>
                {group.tenantSlug ? (
                  <code className={styles.slugBadge}>/t/{group.tenantSlug}</code>
                ) : null}
              </div>

              {queryState?.isPending ? (
                <Skeleton width="60%" height="var(--control-h-md)" />
              ) : queryState?.error ? (
                <p className={styles.emptyGroupText}>
                  Couldn&apos;t load {terms.offices} for this {terms.tenant}.
                </p>
              ) : group.offices.length === 0 ? (
                <p className={styles.emptyGroupText}>No {terms.offices} yet</p>
              ) : viewMode === "cards" ? (
                <div className={styles.orgCardGrid}>
                  {group.offices.map((office) => (
                    <div key={office.id} className={styles.orgCard}>
                      <div className={styles.orgInfo}>
                        <div className={styles.orgTitleRow}>
                          <strong className={styles.orgName} title={office.name}>
                            {office.name}
                          </strong>
                          {isAssignedOffice(office) ? (
                            <Badge variant="neutral">{office.effectiveRoleName ?? "No role"}</Badge>
                          ) : null}
                        </div>
                        <div className={styles.orgMetaRow}>
                          <code className={styles.slugBadge}>
                            /{office.tenantSlug || group.tenantSlug}/{office.slug}
                          </code>
                        </div>
                      </div>
                      <div className={styles.orgCardActions}>
                        <OfficeOpenLink office={office} tenantSlug={group.tenantSlug} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <Stack gap="2">
                  {group.offices.map((office) => (
                    <div key={office.id} className={styles.orgRow}>
                      <div className={styles.orgInfo}>
                        <div className={styles.orgTitleRow}>
                          <strong className={styles.orgName} title={office.name}>
                            {office.name}
                          </strong>
                          {isAssignedOffice(office) ? (
                            <Badge variant="neutral">{office.effectiveRoleName ?? "No role"}</Badge>
                          ) : null}
                        </div>
                        <div className={styles.orgMetaRow}>
                          <code className={styles.slugBadge}>
                            /{office.tenantSlug || group.tenantSlug}/{office.slug}
                          </code>
                        </div>
                      </div>
                      <div className={styles.orgActions}>
                        <OfficeOpenLink office={office} tenantSlug={group.tenantSlug} />
                      </div>
                    </div>
                  ))}
                </Stack>
              )}
            </div>
          );
        })}
      </Stack>
    );
  };

  return (
    <Card>
      <CardHeader>
        <div className={styles.panelHeading}>
          <span className={styles.panelIcon} aria-hidden="true">
            <QrewIcon name="building" size={16} />
          </span>
          <CardTitle>
            My {terms.offices}
            {!tenantsLoading && !tenantsError && !allOfficesPending ? ` (${totalOfficeCount})` : ""}
          </CardTitle>
        </div>
      </CardHeader>

      <CardContent>{renderBody()}</CardContent>
    </Card>
  );
}

/** Opens an office the person is assigned to; any other row says why it cannot be opened. */
function OfficeOpenLink({
  office,
  tenantSlug,
}: {
  office: Parameters<typeof officeHomePath>[1] & {
    tenantSlug?: string;
    assignmentStatus?: string | null;
  };
  tenantSlug: string;
}) {
  const terms = useTerms();
  if (!isAssignedOffice(office)) {
    return <span className={styles.emptyGroupText}>Not assigned to you</span>;
  }
  return (
    <Link
      href={officeHomePath(office.tenantSlug || tenantSlug, office)}
      className={styles.secondaryLink}
    >
      <span>Open {terms.office}</span>
      <QrewIcon name="externalLink" size={13} />
    </Link>
  );
}
