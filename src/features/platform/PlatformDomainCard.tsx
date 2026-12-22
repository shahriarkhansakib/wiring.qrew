"use client";

import React, { useState } from "react";
import { Alert, Badge, Button, Stack, type BadgeVariant } from "@/components/ui";
import type {
  DomainDnsRecordDto,
  DomainLifecycleStatus,
  PlatformTenantDomainDto,
  VerificationRecordStatus,
} from "@/contracts";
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

function recordStatusVariant(status: VerificationRecordStatus): BadgeVariant {
  if (status === "verified") return "success";
  if (status === "failing") return "danger";
  return "warning";
}

function categoryLabel(category: DomainDnsRecordDto["category"]): string {
  if (category === "dns") return "DNS";
  if (category === "certificate") return "Certificate";
  return "Email";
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const isRemoved = domain.status === "removed";
  const isBusy = isChecking || isSettingPrimary || isRemoving;

  async function handleCopy(recordId: string, value: string) {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedId(recordId);
      setTimeout(() => setCopiedId((prev) => (prev === recordId ? null : prev)), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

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

        <div className={styles.recordsWrap}>
          <table className={styles.recordsTable}>
            <thead>
              <tr>
                <th scope="col">Check</th>
                <th scope="col">Type</th>
                <th scope="col">Host</th>
                <th scope="col">Value</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {domain.records.map((rec) => (
                <tr key={rec.id}>
                  <td>{categoryLabel(rec.category)}</td>
                  <td>
                    <span className={styles.monoValue}>{rec.recordType}</span>
                  </td>
                  <td>
                    <span className={styles.monoValue}>{rec.host}</span>
                  </td>
                  <td>
                    <div className={styles.recordValueCell}>
                      <span className={styles.monoValue}>{rec.value}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Copy ${rec.recordType} value for ${rec.host}`}
                        onClick={() => void handleCopy(rec.id, rec.value)}
                      >
                        {copiedId === rec.id ? "Copied" : "Copy"}
                      </Button>
                    </div>
                  </td>
                  <td>
                    <Badge variant={recordStatusVariant(rec.status)}>{rec.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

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
