"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isApiError, useAccountTenants, useTenantAuditLogs } from "@/api";
import {
  Alert,
  Button,
  EmptyState,
  Grid,
  Modal,
  QrewIcon,
  Skeleton,
  Stack,
  StatCard,
  StatusBadge,
} from "@/components/ui";
import { routes } from "@/lib/routes";
import {
  asTenantSlug,
  formatAuditLogDescription,
  formatIsoDateShort,
  formatIsoDateTimeShort,
  isUnauthorizedError,
} from "./account-helpers";
import styles from "./AccountHub.module.css";
import { useTerms } from "@/lib/terms";

interface MonitoringModalContentProps {
  tenantId: string;
  tenantName?: string;
  open?: boolean;
  onClose: () => void;
}

export function MonitoringModalContent({
  tenantId,
  tenantName,
  open = true,
  onClose,
}: MonitoringModalContentProps) {
  const terms = useTerms();
  const router = useRouter();
  const tenantsQuery = useAccountTenants();
  const logsQuery = useTenantAuditLogs(open ? tenantId : "", { limit: 4 });

  const tenant = tenantsQuery.data?.find((item) => item.id === tenantId) ?? null;

  useEffect(() => {
    if (open && (isUnauthorizedError(tenantsQuery.error) || isUnauthorizedError(logsQuery.error))) {
      onClose();
      router.replace(routes.signIn());
    }
  }, [open, tenantsQuery.error, logsQuery.error, onClose, router]);

  const footer = tenant ? (
    <>
      <Button variant="secondary" size="sm" onClick={onClose}>
        Close
      </Button>
      <Link
        href={routes.tenantSuperAdmin(asTenantSlug(tenant.slug), "overview")}
        className={styles.secondaryLink}
        onClick={onClose}
      >
        <QrewIcon name="activity" size={14} />
        <span>{terms.Tenant} Super Admin</span>
      </Link>
      <Link
        href={routes.tenantPortal(asTenantSlug(tenant.slug))}
        className={styles.primaryLink}
        onClick={onClose}
      >
        <span>Open workspace</span>
        <QrewIcon name="externalLink" size={13} />
      </Link>
    </>
  ) : (
    <Button variant="secondary" size="sm" onClick={onClose}>
      Close
    </Button>
  );

  const renderLogs = () => {
    if (logsQuery.isPending) {
      return (
        <Stack gap="2" role="status" aria-live="polite" aria-busy="true">
          <span className="sr-only">Loading recent activity…</span>
          {[0, 1].map((idx) => (
            <div key={idx} className={styles.monitorLogItem} aria-hidden="true">
              <Skeleton width="75%" />
              <Skeleton width="35%" />
            </div>
          ))}
        </Stack>
      );
    }

    if (logsQuery.error) {
      if (isApiError(logsQuery.error) && logsQuery.error.isForbidden) {
        return (
          <Alert
            variant="warning"
            title="Activity logs restricted"
            description={logsQuery.error.message}
          />
        );
      }
      return (
        <Alert
          variant="danger"
          title="Couldn't load recent activity"
          description={logsQuery.error.message}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void logsQuery.refetch()}
              loading={logsQuery.isFetching}
            >
              Retry
            </Button>
          }
        />
      );
    }

    const recentLogs = logsQuery.data ?? [];
    if (recentLogs.length === 0) {
      return (
        <p className={styles.helperCopy}>
          No recent activity recorded for this organization yet.
        </p>
      );
    }

    return (
      <ul className={styles.monitorLogList}>
        {recentLogs.map((log) => (
          <li key={log.id} className={styles.monitorLogItem}>
            <div className={styles.monitorLogText}>
              <strong>{log.actorName || log.actorEmail || "System"}</strong> ·{" "}
              {formatAuditLogDescription(log)}
            </div>
            <div className={styles.monitorLogTime}>{formatIsoDateTimeShort(log.createdAt)}</div>
          </li>
        ))}
      </ul>
    );
  };

  const renderBody = () => {
    if (tenantsQuery.isPending) {
      return (
        <Stack gap="4" role="status" aria-live="polite" aria-busy="true">
          <span className="sr-only">Loading organization monitoring details…</span>
          <Skeleton width="55%" height="var(--space-5)" />
          <Grid columns={{ base: 1, sm: 3 }} gap="2-5">
            <Skeleton variant="rect" height="var(--space-16)" />
            <Skeleton variant="rect" height="var(--space-16)" />
            <Skeleton variant="rect" height="var(--space-16)" />
          </Grid>
        </Stack>
      );
    }

    if (tenantsQuery.error) {
      return (
        <Alert
          variant="danger"
          title="Couldn't load organization"
          description={tenantsQuery.error.message}
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void tenantsQuery.refetch()}
              loading={tenantsQuery.isFetching}
            >
              Retry
            </Button>
          }
        />
      );
    }

    if (!tenant) {
      return (
        <EmptyState
          icon="building2"
          size="sm"
          title="Organization unavailable"
          description="This organization could not be found or is no longer accessible."
        />
      );
    }

    return (
      <Stack gap="4">
        <Stack direction="horizontal" justify="between" align="center" gap="3" wrap>
          <div>
            <strong className={styles.orgName}>{tenant.name}</strong>
            <div className={styles.monitorSubline}>
              Sub-platform: <code className={styles.inlineCode}>/t/{tenant.slug}</code>
            </div>
          </div>
          <StatusBadge status={tenant.status} />
        </Stack>

        <Grid columns={{ base: 1, sm: 3 }} gap="2-5">
          <StatCard label="Role" value={tenant.roleKey ?? "No role"} />
          <StatCard label="Membership" value={tenant.membershipStatus} />
          <StatCard label="Created" value={formatIsoDateShort(tenant.createdAt)} />
        </Grid>

        <div>
          <h4 className={styles.monitorSectionTitle}>Recent Activity</h4>
          {renderLogs()}
        </div>
      </Stack>
    );
  };

  const modalTitle = tenant ? `Monitoring — ${tenant.name}` : tenantName ? `Monitoring — ${tenantName}` : "Monitoring";

  return (
    <Modal open={open} onClose={onClose} title={modalTitle} size="md" footer={footer}>
      {renderBody()}
    </Modal>
  );
}
