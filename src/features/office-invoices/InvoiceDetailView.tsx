"use client";

import Link from "next/link";
import React, { useEffect, useState } from "react";
import {
  isApiError,
  useInvoice,
  useInvoiceTemplates,
  useMyOffices,
  useTenantWorkspaceOffices,
} from "@/api";
import { whenDocumentSaved } from "@/components/invoice-document/useDocumentAutosave";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { Alert, Badge, Button, EmptyState, PageHeader, Skeleton, Stack, Tabs } from "@/components/ui";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { invoiceNumber, safePdfFilename, STATUS_LABELS, STATUS_VARIANTS } from "./invoice-helpers";
import { InvoiceDraftEditor } from "./InvoiceDraftEditor";
import { InvoiceRevisionEditor } from "./InvoiceRevisionEditor";
import { InvoiceRevisionHistory } from "./InvoiceRevisionHistory";
import { IssueInvoiceModal } from "./IssueInvoiceModal";
import styles from "./OfficeInvoices.module.css";
import { PdfExportAction } from "./PdfExportAction";
import { useInvoiceAccess } from "./useInvoiceAccess";
import { VoidInvoiceModal } from "./VoidInvoiceModal";

interface InvoiceDetailViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly tenantSlug: string;
  readonly officeSlug: string;
  readonly invoiceId: string;
}

export function InvoiceDetailView({
  tenantId,
  officeId,
  tenantSlug,
  officeSlug,
  invoiceId,
}: InvoiceDetailViewProps) {
  const access = useInvoiceAccess(tenantId, officeId);
  const query = useInvoice(tenantId, officeId, invoiceId, { enabled: access.read });
  const mine = useMyOffices(tenantId);
  const myOffice = mine.data?.find((o) => o.id === officeId);
  // Someone who is not assigned here (the organization's admin) reads the name from the full list.
  const all = useTenantWorkspaceOffices(mine.data && !myOffice ? tenantId : "");
  const officeName = (myOffice ?? all.data?.find((o) => o.id === officeId))?.name ?? "";
  const templates = useInvoiceTemplates(access.create ? tenantId : "", officeId);
  const [revision, setRevision] = useState(0);
  const [revising, setRevising] = useState(false);
  const [viewTab, setViewTab] = useState<"document" | "history">("document");
  const [issueOpen, setIssueOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  // The editor is seeded only from a fetch made after any just-left editor finished saving.
  const [freshId, setFreshId] = useState<string | null>(null);
  const { refetch } = query;
  useEffect(() => {
    if (!access.read) return;
    let current = true;
    void whenDocumentSaved(invoiceId)
      .then(() => refetch())
      .then((result) => {
        if (current && result.isSuccess) setFreshId(invoiceId);
      });
    return () => {
      current = false;
    };
  }, [access.read, invoiceId, refetch]);
  const reload = () =>
    refetch().then((result) => {
      if (!result.isSuccess) return false;
      setFreshId(invoiceId);
      setRevision((r) => r + 1);
      return true;
    });

  const back = <Link href={routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "invoices")}>Back to the list</Link>;
  const error = query.error;
  const status = isApiError(error) ? error.status : null;

  if (!access.read || status === 403) {
    return <Alert variant="danger" title="Access denied" description="You do not have permission to view this invoice." />;
  }
  if (query.isLoading || (freshId !== invoiceId && !error)) return <Skeleton height="320px" />;
  // An id that is not a UUIDv7 answers 422; to the person it is the same "no such invoice".
  if (status === 404 || status === 422) {
    return <EmptyState icon="invoice" title="Invoice not found" description="It may not exist in this list." action={back} />;
  }
  const invoice = query.data;
  if (!invoice || freshId !== invoiceId) {
    return (
      <Alert
        variant="danger"
        title="Could not load this invoice"
        description={error?.message}
        action={
          <Button size="sm" variant="secondary" onClick={() => void reload()}>
            Retry
          </Button>
        }
      />
    );
  }

  const paperMeta: InvoicePaperMeta = {
    officeName,
    templateName: templates.data?.items.find((t) => t.id === invoice.templateId)?.name ?? "",
    invoiceNumber: invoiceNumber(invoice),
    status: invoice.status,
    revision: invoice.revisionNo,
    voidReason: invoice.voidReason,
  };

  const handlePrint = () => {
    window.print();
  };

  const ledgerHref =
    invoice.clientId && access.readLedger
      ? `${routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug, "finances")}?clientId=${encodeURIComponent(invoice.clientId)}${invoice.billedTo ? `&clientName=${encodeURIComponent(invoice.billedTo)}` : ""}`
      : null;

  const isDraftEditor = invoice.status === "draft" && access.update;
  const hasHistory = invoice.status === "issued" || (invoice.status === "void" && invoice.issuedNumber !== null);

  return (
    <Stack gap="4" className={styles.page}>
      <div className={styles.noPrint}>
        <PageHeader
          title={invoiceNumber(invoice)}
          description={invoice.billedTo ?? "No recipient yet"}
          actions={
            <>
              <Badge variant={STATUS_VARIANTS[invoice.status]}>{STATUS_LABELS[invoice.status]}</Badge>
              {invoice.status === "issued" && invoice.revisionNo > 0 && (
                <Badge variant="info">Revision {invoice.revisionNo}</Badge>
              )}
              {ledgerHref && (
                <Link href={ledgerHref}>Client ledger</Link>
              )}
              {back}
            </>
          }
        />
      </div>

      {isDraftEditor ? (
        <InvoiceDraftEditor
          key={`${invoice.id}-${revision}`}
          tenantId={tenantId}
          officeId={officeId}
          invoice={invoice}
          access={access}
          paperMeta={paperMeta}
          onReload={reload}
          onPrint={handlePrint}
        />
      ) : revising && invoice.status === "issued" && access.reviseValues ? (
        <InvoiceRevisionEditor
          key={`${invoice.id}-rev-${invoice.lockVersion}-${revision}`}
          tenantId={tenantId}
          officeId={officeId}
          invoice={invoice}
          access={access}
          onSaved={() => {
            setRevising(false);
            setViewTab("document");
            void reload();
          }}
          onCancel={() => setRevising(false)}
          onReload={async () => {
            const ok = await reload();
            if (ok) setRevising(false);
            return ok;
          }}
        />
      ) : (
        <>
          <div className={`${styles.actionBar} ${styles.noPrint}`}>
            <div className={styles.actionGroup}>
              {hasHistory && (
                <Tabs
                  ariaLabel="Invoice sections"
                  activeId={viewTab}
                  onChange={(id) => setViewTab(id === "history" ? "history" : "document")}
                  items={[
                    { id: "document", label: "Invoice" },
                    { id: "history", label: "History" },
                  ]}
                />
              )}
            </div>
            <div className={styles.actionGroup}>
              {invoice.computed && (
                <Button type="button" size="sm" variant="secondary" onClick={handlePrint}>
                  Print
                </Button>
              )}
              {invoice.computed && access.exportPdf && (
                <PdfExportAction
                  tenantId={tenantId}
                  officeId={officeId}
                  invoiceId={invoice.id}
                  fallbackFilename={safePdfFilename(invoiceNumber(invoice))}
                  pdfWarnings={invoice.pdfWarnings}
                  onPrint={handlePrint}
                />
              )}
              {invoice.status === "draft" && access.voidInvoice && (
                <Button type="button" size="sm" variant="secondary" onClick={() => setVoidOpen(true)}>
                  Void
                </Button>
              )}
              {invoice.status === "draft" && access.issue && (
                <Button type="button" size="sm" onClick={() => setIssueOpen(true)}>
                  Issue invoice
                </Button>
              )}
              {invoice.status === "issued" && access.reviseValues && (
                <Button type="button" size="sm" variant="secondary" onClick={() => setRevising(true)}>
                  Revise
                </Button>
              )}
              {invoice.status === "issued" && access.voidInvoice && (
                <Button type="button" size="sm" variant="danger" onClick={() => setVoidOpen(true)}>
                  Void
                </Button>
              )}
            </div>
          </div>

          {viewTab === "history" && hasHistory ? (
            <InvoiceRevisionHistory
              tenantId={tenantId}
              officeId={officeId}
              invoice={invoice}
              basePaperMeta={paperMeta}
              canReadMembers={access.readMembers}
              canExportPdf={access.exportPdf}
              onPrint={handlePrint}
            />
          ) : invoice.computed ? (
            <InvoicePaper invoice={invoice.computed} meta={paperMeta} />
          ) : (
            <Alert variant="warning" title="This invoice has formula errors and cannot be shown yet" />
          )}
        </>
      )}

      {!isDraftEditor && (
        <>
          <IssueInvoiceModal
            open={issueOpen}
            onClose={() => setIssueOpen(false)}
            tenantId={tenantId}
            officeId={officeId}
            invoiceId={invoice.id}
            lockVersion={invoice.lockVersion}
            recipientName={invoice.billedTo}
            dueDate={invoice.dueDate}
            currency={invoice.currency}
            computed={invoice.computed}
            problems={invoice.problems}
            onIssued={() => void reload()}
            onReload={() => void reload()}
          />
          <VoidInvoiceModal
            open={voidOpen}
            onClose={() => setVoidOpen(false)}
            tenantId={tenantId}
            officeId={officeId}
            invoiceId={invoice.id}
            invoiceNumber={invoiceNumber(invoice)}
            status={invoice.status}
            lockVersion={invoice.lockVersion}
            onVoided={() => void reload()}
            onReload={() => void reload()}
          />
        </>
      )}
    </Stack>
  );
}
