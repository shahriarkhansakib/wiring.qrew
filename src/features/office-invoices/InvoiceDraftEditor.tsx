"use client";

import React, { useMemo, useRef, useState } from "react";
import { useUpdateInvoice, useOpsFile } from "@/api";
import {
  FileSourcesAlert,
  InvoiceDocumentEditor,
  useFileSources,
} from "@/components/invoice-document";
import { useDocumentAutosave } from "@/components/invoice-document/useDocumentAutosave";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Stack, Tabs } from "@/components/ui";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import {
  addsReservedRow,
  currentComputed,
  toEditorValues,
  toPayload,
  typedHeaderValues,
  withServerRowFlags,
} from "./draft-state";
import {
  invoiceNumber,
  safePdfFilename,
  toCapabilities,
  toDraft,
  toSaveError,
  type InvoiceDraft,
} from "./invoice-helpers";
import { DraftRecipientFields } from "./DraftRecipientFields";
import { IssueInvoiceModal } from "./IssueInvoiceModal";
import styles from "./OfficeInvoices.module.css";
import { PdfExportAction } from "./PdfExportAction";
import { TemplateUpgradeNotice } from "./TemplateUpgradeNotice";
import type { useInvoiceAccess } from "./useInvoiceAccess";
import { VoidInvoiceModal } from "./VoidInvoiceModal";
import type { DocumentError } from "@/lib/formula";

interface InvoiceDraftEditorProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly paperMeta: InvoicePaperMeta;
  /** Fetches the draft again and remounts the editor with it. */
  /** Resolves `false` when the draft could not be fetched. */
  readonly onReload: () => Promise<boolean>;
  readonly onPrint: () => void;
}

export function InvoiceDraftEditor({
  tenantId,
  officeId,
  invoice,
  access,
  paperMeta,
  onReload,
  onPrint,
}: InvoiceDraftEditorProps) {
  const { showToast } = useUiFeedback();
  const update = useUpdateInvoice(tenantId, officeId, invoice.id);
  const [saved, setSaved] = useState(invoice);
  const [draft, setDraft] = useState<InvoiceDraft>(() => toDraft(invoice));
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [issueOpen, setIssueOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [highlightedProblem, setHighlightedProblem] = useState<DocumentError | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  /** Set when the person chose to drop their edits, so leaving does not report them as lost. */
  const discarding = useRef(false);

  const autosave = useDocumentAutosave<InvoiceDraft, InvoiceDto>({
    lockVersion: invoice.lockVersion,
    documentKey: invoice.id,
    save: (payload, lockVersion) => update.mutateAsync({ ...payload, lockVersion }),
    onSaved: (result, { isLatest }) => {
      setSaved(result);
      if (!isLatest) return;
      setDraft((local) => {
        const document = withServerRowFlags(local.document, result.document);
        return document === local.document ? local : { ...local, document };
      });
    },
    onLeaveUnsaved: () => {
      if (!discarding.current) showToast("Your last invoice edits were not saved.", "danger");
    },
  });

  const change = (patch: Partial<InvoiceDraft>) => {
    setHighlightedProblem(null);
    const next = { ...draft, ...patch };
    setDraft(next);
    autosave.schedule(toPayload(next));
    if (patch.document && addsReservedRow(draft.document, patch.document)) void autosave.flush();
  };

  const flushAndOpen = async (openModal: () => void, actionLabel: string) => {
    const ok = await autosave.flush();
    if (!ok) {
      showToast(`Save your pending changes before ${actionLabel}.`, "danger");
      return;
    }
    openModal();
  };

  const handleDraftPrint = async () => {
    if (autosave.dirty) {
      const ok = await autosave.flush();
      if (!ok) {
        showToast("Save your pending changes before printing.", "danger");
        return;
      }
    }
    requestAnimationFrame(() => onPrint());
  };

  const capabilities = useMemo(() => toCapabilities(access), [access]);
  const { sources: fileSources, status: sourcesStatus } = useFileSources(
    tenantId,
    officeId,
    invoice.kind === "file",
  );
  const file = useOpsFile(tenantId, officeId, access.readFiles ? (invoice.fileId ?? "") : "").data;
  const values = useMemo(
    () => ({ ...toEditorValues(draft, saved, file), ...fileSources }),
    [draft, saved, file, fileSources],
  );
  const hasUnsavedEdits = autosave.dirty || autosave.status === "failed";
  const computed = useMemo(
    () => currentComputed(draft, saved, hasUnsavedEdits),
    [draft, saved, hasUnsavedEdits],
  );
  const failure = autosave.status === "failed" ? toSaveError(autosave.error) : null;
  // A missing or non-numeric file value is the server's to report; it shows on its cell.
  const fileProblems = saved.problems.filter((p) => p.code.startsWith("FILE_VALUE_")) as DocumentError[];
  const rowErrors: DocumentError[] = [
    ...fileProblems,
    ...(failure?.lockedRowIds.map((rowId) => ({
      code: "TYPE_MISMATCH" as const,
      message: "This row is locked, so its values cannot change.",
      location: { kind: "row" as const, sectionId: null, rowId },
    })) ?? []),
    ...(highlightedProblem ? [highlightedProblem] : []),
  ];

  const statusText =
    autosave.status === "conflict"
      ? "Not saved"
      : autosave.status === "failed"
        ? "Not saved"
        : autosave.dirty
          ? "Saving…"
          : "All changes saved";

  return (
    <Stack gap="4">
      {autosave.status === "conflict" ? (
        <Alert
          variant="danger"
          title="Someone else changed this invoice"
          description="Autosave has stopped. Reloading replaces your unsaved edits with the latest version."
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                discarding.current = true;
                void onReload().then((ok) => {
                  if (ok) return;
                  discarding.current = false;
                  showToast("Could not reload this invoice.", "danger");
                });
              }}
            >
              Reload
            </Button>
          }
        />
      ) : null}
      {failure ? (
        <Alert
          variant="danger"
          title={failure.title}
          description={failure.description}
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                autosave.schedule(toPayload(draft));
                void autosave.flush();
              }}
            >
              Retry
            </Button>
          }
        />
      ) : null}

      <TemplateUpgradeNotice
        tenantId={tenantId}
        officeId={officeId}
        invoice={saved}
        hasUnsavedEdits={hasUnsavedEdits}
        onApplied={() => void onReload()}
      />

      <div className={`${styles.statusBar} ${styles.noPrint}`}>
        <span role="status">{statusText}</span>
        <div className={styles.actionGroup}>
          <span className={styles.total}>
            {computed ? formatMoney(computed.totalMinor, computed.currency) : "Total unavailable"}
          </span>
          {computed && (
            <Button type="button" size="sm" variant="secondary" onClick={() => void handleDraftPrint()}>
              Print
            </Button>
          )}
          {computed && access.exportPdf && (
            <PdfExportAction
              tenantId={tenantId}
              officeId={officeId}
              invoiceId={invoice.id}
              fallbackFilename={safePdfFilename(invoiceNumber(saved))}
              pdfWarnings={saved.pdfWarnings}
              onPrint={() => void handleDraftPrint()}
            />
          )}
          {access.voidInvoice && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void flushAndOpen(() => setVoidOpen(true), "voiding")}
            >
              Void
            </Button>
          )}
          {access.issue && (
            <Button
              type="button"
              size="sm"
              onClick={() => void flushAndOpen(() => setIssueOpen(true), "issuing")}
            >
              Issue invoice
            </Button>
          )}
        </div>
      </div>

      <div className={styles.noPrint}>
        <Tabs
          ariaLabel="Invoice views"
          activeId={tab}
          onChange={(id) => setTab(id === "preview" ? "preview" : "edit")}
          items={[
            { id: "edit", label: "Edit" },
            { id: "preview", label: "Preview" },
          ]}
        />
      </div>

      {tab === "preview" ? (
        computed ? (
          <InvoicePaper invoice={computed} meta={paperMeta} />
        ) : (
          <Alert variant="warning" title="Fix the formula errors to preview this invoice" />
        )
      ) : (
        <>
          <div className={styles.noPrint}>
            <Stack gap="4">
              <Stack gap="3" className={styles.panel}>
                <DraftRecipientFields
                  file={file}
                  tenantId={tenantId}
                  officeId={officeId}
                  clientsEnabled={access.clients}
                  value={{ clientId: draft.clientId, recipientName: draft.recipientName }}
                  clientName={saved.billedTo}
                  clientError={failure?.fields.clientId}
                  nameError={failure?.fields.recipientName}
                  onChange={change}
                />
                <div className={styles.formGrid}>
                  <Input
                    type="date"
                    label="Due date"
                    value={draft.dueDate ?? ""}
                    error={failure?.fields.dueDate}
                    onChange={(e) => change({ dueDate: e.target.value || null })}
                  />
                  <Input
                    label="Payment terms"
                    value={draft.paymentTerms ?? ""}
                    maxLength={500}
                    error={failure?.fields.paymentTerms}
                    onChange={(e) => change({ paymentTerms: e.target.value })}
                  />
                  <Input
                    label="Exchange rate"
                    value={draft.exchangeRate ?? ""}
                    inputMode="decimal"
                    error={failure?.fields.exchangeRate}
                    onChange={(e) => change({ exchangeRate: e.target.value })}
                  />
                </div>
              </Stack>

              <div ref={editorRef}>
                {invoice.kind === "file" ? <FileSourcesAlert {...sourcesStatus} /> : null}
                <InvoiceDocumentEditor
                  document={draft.document}
                  onChange={(document) => change({ document })}
                  values={values}
                  onChangeValues={(next) =>
                    change({ headerValues: typedHeaderValues(draft.document, next.headerValues ?? {}) })
                  }
                  errors={rowErrors}
                  capabilities={capabilities}
                />
              </div>
            </Stack>
          </div>
          {computed && (
            <div className={styles.printOnly}>
              <InvoicePaper invoice={computed} meta={paperMeta} />
            </div>
          )}
        </>
      )}

      <IssueInvoiceModal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        tenantId={tenantId}
        officeId={officeId}
        invoiceId={invoice.id}
        lockVersion={autosave.getLockVersion()}
        recipientName={draft.recipientName ?? saved.billedTo}
        dueDate={draft.dueDate}
        currency={saved.currency}
        computed={computed}
        problems={saved.problems}
        onIssued={() => {
          discarding.current = true;
          void onReload();
        }}
        onJumpToProblem={(problem) => {
          setTab("edit");
          setHighlightedProblem({
            code: problem.code as DocumentError["code"],
            message: problem.message,
            location: problem.location as DocumentError["location"],
          });
          setTimeout(() => {
            editorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          }, 50);
        }}
        onReload={() => {
          discarding.current = true;
          void onReload();
        }}
      />

      <VoidInvoiceModal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        tenantId={tenantId}
        officeId={officeId}
        invoiceId={invoice.id}
        invoiceNumber={invoiceNumber(saved)}
        status={saved.status}
        lockVersion={autosave.getLockVersion()}
        onVoided={() => {
          discarding.current = true;
          void onReload();
        }}
        onReload={() => {
          discarding.current = true;
          void onReload();
        }}
      />
    </Stack>
  );
}
