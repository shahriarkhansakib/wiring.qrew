"use client";

import React, { useMemo, useState } from "react";
import { useInvoiceRevision, useInvoiceRevisions, useOfficeMembers } from "@/api";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { Alert, Badge, Button, Skeleton, Stack } from "@/components/ui";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { buildAuthorNameMap, invoiceNumber, safePdfFilename } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";
import { PdfExportAction } from "./PdfExportAction";

interface InvoiceRevisionHistoryProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly basePaperMeta: InvoicePaperMeta;
  readonly canReadMembers: boolean;
  readonly canExportPdf: boolean;
  readonly onPrint: () => void;
}

export function InvoiceRevisionHistory({
  tenantId,
  officeId,
  invoice,
  basePaperMeta,
  canReadMembers,
  canExportPdf,
  onPrint,
}: InvoiceRevisionHistoryProps) {
  const revisionsQuery = useInvoiceRevisions(tenantId, officeId, invoice.id);
  const membersQuery = useOfficeMembers(canReadMembers ? tenantId : "", officeId);
  const [selectedRevisionNo, setSelectedRevisionNo] = useState<number | null>(null);

  const selectedQuery = useInvoiceRevision(
    tenantId,
    officeId,
    invoice.id,
    selectedRevisionNo,
  );

  const authorNames = useMemo(
    () => buildAuthorNameMap(membersQuery.data, canReadMembers),
    [canReadMembers, membersQuery.data],
  );

  if (selectedRevisionNo !== null) {
    if (selectedQuery.isLoading) return <Skeleton height="240px" />;
    if (selectedQuery.error || !selectedQuery.data) {
      return (
        <Stack gap="3">
          <Alert
            variant="danger"
            title="Could not load revision"
            description={selectedQuery.error?.message}
            action={
              <Button size="sm" variant="secondary" onClick={() => setSelectedRevisionNo(null)}>
                Back to history
              </Button>
            }
          />
        </Stack>
      );
    }
    const rev = selectedQuery.data;
    const revMeta: InvoicePaperMeta = {
      ...basePaperMeta,
      status: invoice.status,
      revision: rev.revisionNo,
    };
    return (
      <Stack gap="4">
        <div className={`${styles.actionBar} ${styles.noPrint}`}>
          <div className={styles.actionGroup}>
            <Button size="sm" variant="secondary" onClick={() => setSelectedRevisionNo(null)}>
              Back to history
            </Button>
            <Badge variant="info">
              {rev.revisionNo === 0 ? "Revision 0 (Issued)" : `Revision ${rev.revisionNo}`}
            </Badge>
            {rev.reason && <span className={styles.hintText}>Reason: {rev.reason}</span>}
          </div>
          <div className={styles.actionGroup}>
            <Button size="sm" variant="secondary" onClick={onPrint}>
              Print
            </Button>
            {canExportPdf && (
              <>
                <PdfExportAction
                  tenantId={tenantId}
                  officeId={officeId}
                  invoiceId={invoice.id}
                  fallbackFilename={`${safePdfFilename(invoiceNumber(invoice)).replace(/\.pdf$/, "")}-rev-${rev.revisionNo}.pdf`}
                  pdfWarnings={[]}
                  revisionNo={rev.revisionNo}
                  onPrint={onPrint}
                />
                <span className={styles.hintText}>
                  Print is safer than PDF for non-Latin text.
                </span>
              </>
            )}
          </div>
        </div>
        <InvoicePaper invoice={rev.computed} meta={revMeta} />
      </Stack>
    );
  }

  if (revisionsQuery.isLoading) return <Skeleton height="160px" />;
  if (revisionsQuery.error) {
    return (
      <Alert
        variant="danger"
        title="Could not load revision history"
        description={revisionsQuery.error.message}
        action={
          <Button size="sm" variant="secondary" onClick={() => void revisionsQuery.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  const items = revisionsQuery.data?.items ?? [];
  if (items.length === 0) {
    return (
      <Alert
        variant="info"
        title="No revisions yet"
        description="Revisions appear here after an invoice is issued and revised."
      />
    );
  }

  return (
    <Stack gap="3">
      <ul className={styles.differences}>
        {items.map((item) => {
          const author = item.authorId ? authorNames.get(item.authorId) : undefined;
          return (
            <li key={item.id} className={styles.historyRow}>
              <div className={styles.historyMeta}>
                <div className={styles.diffHeader}>
                  <Badge variant={item.revisionNo === 0 ? "neutral" : "info"}>
                    {item.revisionNo === 0 ? "Revision 0 (Issued)" : `Revision ${item.revisionNo}`}
                  </Badge>
                  <span className={styles.mono}>
                    {formatMoney(item.totalMinor, invoice.currency)}
                  </span>
                </div>
                <span className={styles.hintText}>
                  {new Date(item.createdAt).toLocaleString()}
                  {author ? ` · ${author}` : ""}
                </span>
                {item.reason && <span>{item.reason}</span>}
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setSelectedRevisionNo(item.revisionNo)}
              >
                View
              </Button>
            </li>
          );
        })}
      </ul>
    </Stack>
  );
}
