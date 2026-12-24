"use client";

import React, { useState } from "react";
import { isApiError, useApplyTemplateUpgrade, useInvoiceTemplateUpgrade } from "@/api";
import { buildTokenLabels } from "@/components/invoice-document";
import { Alert, Button, Modal } from "@/components/ui";
import type { InvoiceDifference, InvoiceDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { describeDifference } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";

interface TemplateUpgradeNoticeProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  /** Unsaved edits would be lost, so applying waits for them. */
  readonly hasUnsavedEdits: boolean;
  readonly onApplied: () => void;
}

const KIND_LABELS: Record<InvoiceDifference["kind"], string> = {
  added: "Added",
  removed: "Removed",
  changed: "Changed",
};

function describe(
  difference: InvoiceDifference,
  labels: Readonly<Record<string, string>>,
): string | null {
  const { before, after, note } = describeDifference(difference, labels);
  if (note) return note;
  if (difference.kind === "removed") return before ? `Lost: ${before}` : null;
  if (difference.kind === "added") return after;
  return `${before ?? "empty"} → ${after ?? "empty"}`;
}

export function TemplateUpgradeNotice({
  tenantId,
  officeId,
  invoice,
  hasUnsavedEdits,
  onApplied,
}: TemplateUpgradeNoticeProps) {
  const [open, setOpen] = useState(false);
  const upgrade = useInvoiceTemplateUpgrade(tenantId, officeId, invoice.id, invoice.lockVersion);
  const apply = useApplyTemplateUpgrade(tenantId, officeId, invoice.id);

  const error = upgrade.error;
  if (isApiError(error) && (error.status === 404 || error.status === 409)) return null;
  if (error) {
    return <Alert variant="warning" title="Could not check for a newer template" description={error.message} />;
  }
  const data = upgrade.data;
  if (!data || data.versionNo <= invoice.templateVersionNo) return null;

  // What was removed is named only by the old document.
  const labels = { ...buildTokenLabels(invoice.document), ...buildTokenLabels(data.document) };

  return (
    <>
      <Alert
        variant="info"
        title={`Template version ${data.versionNo} is available`}
        description={`This draft uses version ${invoice.templateVersionNo}.`}
        action={
          <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
            Review changes
          </Button>
        }
      />
      {open ? (
        <Modal
          open
          onClose={() => setOpen(false)}
          title={`Changes in version ${data.versionNo}`}
          footer={
            <>
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Keep this version
              </Button>
              <Button
                variant="primary"
                disabled={hasUnsavedEdits || apply.isPending || upgrade.isPlaceholderData}
                onClick={() =>
                  apply.mutate(invoice.lockVersion, {
                    onSuccess: () => {
                      setOpen(false);
                      onApplied();
                    },
                  })
                }
              >
                {apply.isPending ? "Applying…" : "Apply"}
              </Button>
            </>
          }
        >
          {hasUnsavedEdits ? (
            <Alert variant="warning" title="Your edits are not saved yet" description="Apply once they are saved." />
          ) : null}
          {apply.error ? (
            <Alert variant="danger" title="Could not apply the new version" description={apply.error.message} />
          ) : null}
          {data.computed ? (
            <p>New total: {formatMoney(data.computed.totalMinor, data.computed.currency)}</p>
          ) : null}
          <ul className={styles.differences}>
            {data.differences.map((difference, index) => {
              const detail = describe(difference, labels);
              return (
                <li key={`${difference.target}-${difference.id}-${index}`} className={styles.difference}>
                  <strong>
                    {KIND_LABELS[difference.kind]} {difference.target}: {difference.label}
                  </strong>
                  {detail ? (
                    <span className={difference.kind === "removed" ? styles.lost : undefined}>{detail}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Modal>
      ) : null}
    </>
  );
}
