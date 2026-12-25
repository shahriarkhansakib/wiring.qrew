"use client";

import React, { useState } from "react";
import { Badge, type BadgeVariant, Button, DataTable, type DataTableColumn } from "@/components/ui";
import type { DomainDnsRecordDto, VerificationRecordStatus } from "@/contracts";
import styles from "./PlatformTenantDomainsTab.module.css";

const STATUS_VARIANT: Record<VerificationRecordStatus, BadgeVariant> = {
  verified: "success",
  failing: "danger",
  pending: "warning",
};

const CATEGORY_LABEL: Record<DomainDnsRecordDto["category"], string> = {
  dns: "DNS",
  certificate: "Certificate",
  email: "Email",
};

/** The DNS records a client has to add, for a web address or an email sender. */
export function DnsRecordsTable({
  records,
  ariaLabel,
}: {
  readonly records: readonly DomainDnsRecordDto[];
  readonly ariaLabel: string;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopy(recordId: string, value: string) {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedId(recordId);
      setTimeout(() => setCopiedId((prev) => (prev === recordId ? null : prev)), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  const columns: DataTableColumn<DomainDnsRecordDto>[] = [
    { key: "category", header: "Check", render: (rec) => CATEGORY_LABEL[rec.category] },
    {
      key: "recordType",
      header: "Type",
      render: (rec) => <span className={styles.monoValue}>{rec.recordType}</span>,
    },
    {
      key: "host",
      header: "Host",
      render: (rec) => <span className={styles.monoValue}>{rec.host}</span>,
    },
    {
      key: "value",
      header: "Value",
      render: (rec) => (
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
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (rec) => <Badge variant={STATUS_VARIANT[rec.status]}>{rec.status}</Badge>,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={records}
      rowKey={(rec) => rec.id}
      ariaLabel={ariaLabel}
      emptyTitle="No DNS records"
      emptyDescription="Records appear here once the address is set up."
    />
  );
}
