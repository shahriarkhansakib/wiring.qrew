"use client";

import React, { useMemo, useRef, useState } from "react";
import { isApiError, useOpsFile } from "@/api";
import {
  FileSourcesAlert,
  InvoiceDocumentEditor,
  InvoiceDocumentFill,
  useEditHistory,
  useFileSources,
  type EditHistoryControls,
  type InvoiceDocumentValues,
} from "@/components/invoice-document";
import { InvoicePaper, type InvoicePaperMeta } from "@/components/invoice-paper";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Stack } from "@/components/ui";
import type { InvoiceDto } from "@/contracts/qrew1/invoices";
import { templateRowsOf } from "@/lib/invoice-template-rows";
import {
  addsReservedRow,
  currentResult,
  headerGroup,
  toEditorValues,
  toPayload,
  typedHeaderValues,
} from "./draft-state";
import {
  canUseEditMode,
  invoiceNumber,
  staleInvoiceTitle,
  toCapabilities,
  toDraft,
  toSaveError,
  type DraftFieldErrors,
  type InvoiceDraft,
} from "./invoice-helpers";
import { DraftRecipientFields } from "./DraftRecipientFields";
import { DraftStatusBar } from "./DraftStatusBar";
import { DraftTermsFields } from "./DraftTermsFields";
import { invoiceWarnings } from "./invoice-warnings";
import { InvoiceModeTabs, type InvoiceMode } from "./InvoiceModeTabs";
import { InvoiceWarnings } from "./InvoiceWarnings";
import { IssueInvoiceModal } from "./IssueInvoiceModal";
import styles from "./OfficeInvoices.module.css";
import { TemplateUpgradeNotice } from "./TemplateUpgradeNotice";
import type { useInvoiceAccess } from "./useInvoiceAccess";
import { useInvoiceDraftSave } from "./useInvoiceDraftSave";
import { VoidInvoiceModal } from "./VoidInvoiceModal";
import type { DocumentError } from "@/lib/formula";

interface InvoiceDraftEditorProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly paperMeta: InvoicePaperMeta;
  /** Fetches the draft again and remounts the editor; `false` when it could not be fetched. */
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
  const history = useEditHistory<InvoiceDraft>(() => toDraft(invoice));
  const draft = history.value;
  const [chosenMode, setChosenMode] = useState<InvoiceMode>("fill");
  /** Names of the template lines, also of those deleted since the page was opened. */
  const [firstRows] = useState(() => templateRowsOf(invoice));
  const [issueOpen, setIssueOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [highlightedProblem, setHighlightedProblem] = useState<DocumentError | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  /** Set when the person chose to drop their edits, so leaving does not report them as lost. */
  const discarding = useRef(false);

  const { autosave, saved, fieldErrors, hasFieldErrors } = useInvoiceDraftSave({
    tenantId,
    officeId,
    invoice,
    history,
    onReload,
    onLeaveUnsaved: () => {
      if (!discarding.current) showToast("Your last invoice edits were not saved.", "danger");
    },
  });

  const change = (patch: Partial<InvoiceDraft>, group?: string) => {
    setHighlightedProblem(null);
    const next = { ...draft, ...patch };
    history.push(next, group);
    autosave.schedule(toPayload(next));
    if (patch.document && addsReservedRow(draft.document, patch.document)) void autosave.flush();
  };

  const step = (next: InvoiceDraft | null) => {
    if (next === null) return;
    setHighlightedProblem(null);
    autosave.schedule(toPayload(next));
  };
  const historyControls: EditHistoryControls = {
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    undo: () => step(history.undo()),
    redo: () => step(history.redo()),
    rewriteDocument: (update) =>
      step(history.rewrite((value) => ({ ...value, document: update(value.document) }))),
  };

  const flushAndOpen = async (openModal: () => void, actionLabel: string) => {
    const ok = await autosave.flush();
    if (!ok) {
      showToast(`Save your pending changes before ${actionLabel}.`, "danger");
      return;
    }
    if (hasFieldErrors()) {
      showToast(`Fix the marked fields before ${actionLabel}.`, "danger");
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
  const canEdit = canUseEditMode(capabilities);
  const mode = chosenMode === "edit" && !canEdit ? "fill" : chosenMode;
  const templateRows = useMemo(
    () => ({ ...templateRowsOf(saved), ...firstRows }),
    [saved, firstRows],
  );
  const { sources: fileSources, status: sourcesStatus } = useFileSources(
    tenantId,
    officeId,
    invoice.kind === "file",
  );
  const file = useOpsFile(tenantId, officeId, access.readFiles ? (invoice.fileId ?? "") : "").data;
  const values = useMemo(
    () => ({ ...toEditorValues(draft, saved, file), ...fileSources, templateRows }),
    [draft, saved, file, fileSources, templateRows],
  );
  const hasUnsavedEdits = autosave.dirty || autosave.status === "failed";
  const { computed, formulaWarnings } = useMemo(
    () => currentResult(draft, saved, hasUnsavedEdits, templateRows),
    [draft, saved, hasUnsavedEdits, templateRows],
  );
  const warnings = invoiceWarnings({
    clientId: draft.clientId,
    recipientName: draft.recipientName,
    computed,
    formulaWarnings,
    problems: saved.problems,
  });
  const failure = autosave.status === "failed" ? toSaveError(autosave.error, draft.document) : null;
  const errors: DraftFieldErrors = { ...fieldErrors, ...failure?.fields };
  const staleCode = isApiError(autosave.error) ? autosave.error.code : undefined;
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

  const editorProps = {
    document: draft.document,
    history: historyControls,
    onChange: (document: InvoiceDraft["document"], group?: string) => change({ document }, group),
    values,
    onChangeValues: (next: InvoiceDocumentValues) =>
      change(
        { headerValues: typedHeaderValues(draft.document, next.headerValues ?? {}) },
        headerGroup(values.headerValues, next.headerValues),
      ),
    errors: rowErrors,
    capabilities,
  };

  const statusText =
    autosave.status === "conflict"
      ? "Not saved"
      : autosave.status === "failed"
        ? "Not saved"
        : autosave.dirty
          ? "Saving…"
          : Object.keys(fieldErrors).length > 0
            ? "Saved, except the marked fields"
            : "All changes saved";

  return (
    <Stack gap="4">
      {autosave.status === "conflict" ? (
        <Alert
          variant="danger"
          title={staleInvoiceTitle(staleCode) ?? "Someone else changed this invoice"}
          description="Your last edits were not saved. Reload to see the invoice as it is now; those edits are dropped."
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

      <DraftStatusBar
        tenantId={tenantId}
        officeId={officeId}
        invoice={saved}
        computed={computed}
        access={access}
        statusText={statusText}
        onPrint={() => void handleDraftPrint()}
        onVoid={() => void flushAndOpen(() => setVoidOpen(true), "voiding")}
        onIssue={() => void flushAndOpen(() => setIssueOpen(true), "issuing")}
      />

      <div className={styles.noPrint}>
        <InvoiceWarnings warnings={warnings} />
      </div>

      <InvoiceModeTabs
        modes={canEdit ? ["fill", "preview", "edit"] : ["fill", "preview"]}
        active={mode}
        onChange={setChosenMode}
      />

      {mode === "preview" ? (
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
                  clientError={errors.clientId}
                  nameError={errors.recipientName}
                  onChange={(next) => change(next, "recipient")}
                />
                <DraftTermsFields draft={draft} errors={errors} onChange={change} />
              </Stack>

              <div ref={editorRef}>
                {invoice.kind === "file" ? <FileSourcesAlert {...sourcesStatus} /> : null}
                {mode === "edit" ? (
                  <InvoiceDocumentEditor {...editorProps} documentKey={invoice.id} />
                ) : (
                  <InvoiceDocumentFill {...editorProps} />
                )}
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
        warnings={warnings}
        onIssued={() => {
          discarding.current = true;
          void onReload();
        }}
        onJumpToProblem={(problem) => {
          setChosenMode(problem.location.kind === "cell" ? "fill" : "edit");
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
