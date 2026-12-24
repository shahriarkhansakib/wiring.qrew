import React from "react";
import { Button } from "@/components/ui";
import type { ComputedInvoice, InvoiceDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { invoiceNumber, safePdfFilename } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";
import { PdfExportAction } from "./PdfExportAction";
import type { useInvoiceAccess } from "./useInvoiceAccess";

interface DraftStatusBarProps {
  readonly tenantId: string;
  readonly officeId: string;
  /** As last saved. */
  readonly invoice: InvoiceDto;
  readonly computed: ComputedInvoice | null;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly statusText: string;
  readonly onPrint: () => void;
  readonly onVoid: () => void;
  readonly onIssue: () => void;
}

/** Whether a draft is saved, its total, and what can be done with it. */
export function DraftStatusBar({
  tenantId,
  officeId,
  invoice,
  computed,
  access,
  statusText,
  onPrint,
  onVoid,
  onIssue,
}: DraftStatusBarProps) {
  return (
    <div className={`${styles.statusBar} ${styles.noPrint}`}>
      <span role="status">{statusText}</span>
      <div className={styles.actionGroup}>
        <span className={styles.total}>
          {computed ? formatMoney(computed.totalMinor, computed.currency) : "Total unavailable"}
        </span>
        {computed && (
          <Button type="button" size="sm" variant="secondary" onClick={onPrint}>
            Print
          </Button>
        )}
        {computed && access.exportPdf && (
          <PdfExportAction
            tenantId={tenantId}
            officeId={officeId}
            invoiceId={invoice.id}
            fallbackFilename={safePdfFilename(invoiceNumber(invoice))}
            pdfWarnings={invoice.pdfWarnings}
            onPrint={onPrint}
          />
        )}
        {access.voidInvoice && (
          <Button type="button" size="sm" variant="secondary" onClick={onVoid}>
            Void
          </Button>
        )}
        {access.issue && (
          <Button type="button" size="sm" onClick={onIssue}>
            Issue invoice
          </Button>
        )}
      </div>
    </div>
  );
}
