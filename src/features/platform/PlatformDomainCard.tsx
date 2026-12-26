"use client";

import React from "react";
import { Alert, Badge, Button, Stack, type BadgeVariant } from "@/components/ui";
import type { DomainLifecycleStatus, PlatformTenantDomainDto } from "@/contracts";
import { DnsRecordsTable } from "./DnsRecordsTable";
import styles from "./PlatformTenantDomainsTab.module.css";

interface PlatformDomainCardProps {
  readonly domain: PlatformTenantDomainDto;
  readonly canManage: boolean;
  readonly isChecking: boolean;
  readonly isSettingPrimary: boolean;
  readonly isRemoving: boolean;
  readonly onCheck: (domainId: string) => void;
  readonly onSetPrimary: (domainId: string) => void;
  readonly onRemove: (domain: PlatformTenantDomainDto) => void;
}

function lifecycleBadgeVariant(status: DomainLifecycleStatus): BadgeVariant {
  if (status === "active") return "success";
  if (status === "pending") return "warning";
  return "neutral";
}

export function PlatformDomainCard({
  domain,
  canManage,
  isChecking,
  isSettingPrimary,
  isRemoving,
  onCheck,
  onSetPrimary,
  onRemove,
}: PlatformDomainCardProps) {
  const isRemoved = domain.status === "removed";
  const isBusy = isChecking || isSettingPrimary || isRemoving;

  return (
    <div className={styles.domainCard} data-testid={`platform-domain-card-${domain.hostname}`}>
      <Stack gap="3">
        <div className={styles.domainHeader}>
          <div className={styles.hostnameRow}>
            <span className={styles.hostname}>{domain.hostname}</span>
            <Badge variant={lifecycleBadgeVariant(domain.status)}>{domain.status}</Badge>
            {domain.isPrimary ? <Badge variant="accent">Primary</Badge> : null}
            {domain.status === "active" && domain.lastRecheckFailed ? (
              <Badge variant="danger">Recheck failing</Badge>
            ) : null}
          </div>

          <Stack direction="horizontal" gap="2" wrap>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canManage || isRemoved || isBusy}
              loading={isChecking}
              onClick={() => onCheck(domain.id)}
            >
              Check now
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={!canManage || domain.status !== "active" || domain.isPrimary || isBusy}
              loading={isSettingPrimary}
              onClick={() => onSetPrimary(domain.id)}
            >
              Set primary
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={!canManage || isRemoved || isBusy}
              loading={isRemoving}
              onClick={() => onRemove(domain)}
            >
              Remove
            </Button>
          </Stack>
        </div>

        {domain.status === "active" && domain.lastRecheckFailed ? (
          <Alert
            variant="warning"
            title="Scheduled recheck failed — address is still serving"
            description={
              domain.lastRecheckError ??
              "DNS verification failed on the latest recheck. Fix the DNS record and run Check now."
            }
          />
        ) : null}

        <DnsRecordsTable
          records={domain.records}
          ariaLabel={`DNS records for ${domain.hostname}`}
        />

        {domain.lastCheckedAt ? (
          <span className={styles.metaText}>
            Last checked: {new Date(domain.lastCheckedAt).toLocaleString()}
          </span>
        ) : (
          <span className={styles.metaText}>Not checked yet.</span>
        )}
      </Stack>
    </div>
  );
}
