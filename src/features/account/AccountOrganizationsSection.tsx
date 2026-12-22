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
  QrewIcon,
  Skeleton,
  Stack,
  StatusBadge,
  Tabs,
} from "@/components/ui";
import type { TenantWithRoleDto } from "@/contracts";
import type { LandingViewMode } from "@/lib/landing";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import { asTenantSlug } from "./account-helpers";
import styles from "./AccountHub.module.css";

const VIEW_MODE_TABS = [
  { id: "cards", label: "Cards" },
  { id: "list", label: "List" },
];

interface AccountOrganizationsSectionProps {
  tenants: readonly TenantWithRoleDto[];
  viewMode: LandingViewMode;
  onViewModeChange: (mode: LandingViewMode) => void;
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  onRetry: () => void;
  onOpenMonitoring: (tenant: TenantWithRoleDto) => void;
}

function TenantsSkeleton() {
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
  viewMode,
  onViewModeChange,
  isLoading,
  isFetching,
  error,
  onRetry,
  onOpenMonitoring,
}: AccountOrganizationsSectionProps) {
  const terms = useTerms();

  const renderBody = () => {
    if (isLoading) return <TenantsSkeleton />;

    if (error) {
      if (isApiError(error) && error.isForbidden) {
        return (
          <Alert
            variant="warning"
            title={`You don't have access to ${terms.tenants}`}
            description={error.message}
          />
        );
      }
      return (
        <Alert
          variant="danger"
          title={`Couldn't load ${terms.tenants}`}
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
          title={`You are not a ${terms.member} of any ${terms.tenant} yet`}
          description={`When you are added to a ${terms.tenant}, it will appear here so you can open its workspace.`}
        />
      );
    }

    if (viewMode === "cards") {
      return (
        <div className={styles.orgCardGrid}>
          {tenants.map((org) => (
            <div key={org.id} className={styles.orgCard}>
              <div className={styles.orgInfo}>
                <div className={styles.orgTitleRow}>
                  <strong className={styles.orgName} title={org.name}>
                    {org.name}
                  </strong>
                  <Badge variant="accent">{org.roleKey ?? "No role"}</Badge>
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
        {tenants.map((org) => (
          <div key={org.id} className={styles.orgRow}>
            <div className={styles.orgInfo}>
              <div className={styles.orgTitleRow}>
                <strong className={styles.orgName} title={org.name}>
                  {org.name}
                </strong>
                <Badge variant="accent">{org.roleKey ?? "No role"}</Badge>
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

  return (
    <Card>
      <CardHeader className={styles.cardHeaderSplit}>
        <div className={styles.panelHeading}>
          <span className={styles.panelIcon} aria-hidden="true">
            <QrewIcon name="building2" size={16} />
          </span>
          <CardTitle>
            My {terms.tenants}
            {!isLoading && !error ? ` (${tenants.length})` : ""}
          </CardTitle>
        </div>

        <div className={styles.toolbarControls}>
          <Tabs
            items={VIEW_MODE_TABS}
            activeId={viewMode}
            onChange={(id) => onViewModeChange(id === "list" ? "list" : "cards")}
            ariaLabel="Display mode"
          />
        </div>
      </CardHeader>

      <CardContent>{renderBody()}</CardContent>
    </Card>
  );
}
