"use client";

import React, { useState } from "react";
import { isApiError, useInvoiceTemplateVersion, useInvoiceTemplateVersions } from "@/api";
import type { ClientFieldOption, FileFieldOption } from "@/components/invoice-document";
import { Alert, Button, EmptyState, Skeleton, Stack } from "@/components/ui";
import type { InvoiceTemplateDto } from "@/contracts";
import { TemplatePaper } from "./TemplatePaper";
import styles from "./InvoiceTemplates.module.css";

interface VersionsPanelProps {
  tenantId: string;
  officeId: string;
  template: InvoiceTemplateDto;
  currency: string;
  clientFields: readonly ClientFieldOption[];
  fileFields?: readonly FileFieldOption[];
}

export function VersionsPanel({
  fileFields,
  tenantId,
  officeId,
  template,
  currency,
  clientFields,
}: VersionsPanelProps) {
  const versions = useInvoiceTemplateVersions(tenantId, officeId, template.id);
  const [selected, setSelected] = useState<number | null>(null);
  const version = useInvoiceTemplateVersion(tenantId, officeId, template.id, selected);

  if (versions.error) {
    return (
      <Alert
        variant="danger"
        title="Unable to load versions"
        description={isApiError(versions.error) ? versions.error.message : undefined}
        action={
          <Button variant="secondary" size="sm" onClick={() => void versions.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }
  if (!versions.data) return <Skeleton height="120px" />;
  if (versions.data.items.length === 0) {
    return (
      <EmptyState
        variant="card"
        title="No published versions"
        description="Publish the template to create version 1."
      />
    );
  }

  return (
    <Stack gap="4">
      <ul className={styles.list}>
        {versions.data.items.map((item) => (
          <li key={item.id} className={styles.versionRow}>
            <div>
              <strong>Version {item.versionNo}</strong>
              <p className={styles.muted}>
                {new Date(item.publishedAt).toLocaleString()}
                {item.note ? ` · ${item.note}` : ""}
              </p>
            </div>
            <Button
              variant={selected === item.versionNo ? "primary" : "secondary"}
              size="sm"
              aria-pressed={selected === item.versionNo}
              onClick={() => setSelected(selected === item.versionNo ? null : item.versionNo)}
            >
              View v{item.versionNo}
            </Button>
          </li>
        ))}
      </ul>
      {selected !== null && version.isPending ? <Skeleton height="360px" /> : null}
      {version.error ? <Alert variant="danger" title="Unable to load this version" /> : null}
      {selected !== null && version.data ? (
        <TemplatePaper
          tenantId={tenantId}
          officeId={officeId}
          templateName={`${template.name} · version ${version.data.versionNo}`}
          fileFields={fileFields}
          document={version.data.document}
          currency={currency}
          clientFields={clientFields}
        />
      ) : null}
    </Stack>
  );
}
