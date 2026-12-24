"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useCreateInvoiceRevision, usePreviewInvoiceRevision, useOpsFile } from "@/api";
import {
  buildTokenLabels,
  completeDocumentNumbers,
  completeHeaderNumbers,
  FileSourcesAlert,
  InvoiceDocumentEditor,
  InvoiceDocumentFill,
  sanitizeTransientNumeric,
  saveErrorReasons,
  useEditHistory,
  useFileSources,
  type InvoiceDocumentValues,
} from "@/components/invoice-document";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Checkbox,
  ConfirmDialog,
  DescriptionList,
  Input,
  Stack,
} from "@/components/ui";
import type {
  InvoiceDocument,
  InvoiceDto,
  InvoiceHeaderValues,
  InvoiceRevisionPreviewDto,
  PreviewInvoiceRevisionRequest,
} from "@/contracts/qrew1/invoices";
import { computeDocument } from "@/lib/formula";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { templateRowsOf } from "@/lib/invoice-template-rows";
import { currencyExponent, formatMoney } from "@/lib/money";
import { sameData } from "@/lib/same-data";
import { headerGroup, resolvedHeaderValues, typedHeaderValues } from "./draft-state";
import {
  canUseEditMode,
  invoiceNumber,
  staleInvoiceTitle,
  toRevisionCapabilities,
} from "./invoice-helpers";
import { InvoiceModeTabs, type InvoiceMode } from "./InvoiceModeTabs";
import { RevisionReviewModal } from "./RevisionReviewModal";
import { useLeaveGuard } from "./useLeaveGuard";
import styles from "./OfficeInvoices.module.css";
import type { useInvoiceAccess } from "./useInvoiceAccess";

interface RevisionDraft {
  readonly document: InvoiceDocument;
  readonly headerValues: InvoiceHeaderValues;
  readonly recipientName: string;
  readonly dueDate: string;
  readonly paymentTerms: string;
  readonly exchangeRate: string;
}

interface InvoiceRevisionEditorProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly onSaved: (updated: InvoiceDto) => void;
  readonly onCancel: () => void;
  readonly onReload: () => Promise<boolean>;
}

export function InvoiceRevisionEditor({
  tenantId,
  officeId,
  invoice: latest,
  access,
  onSaved,
  onCancel,
  onReload,
}: InvoiceRevisionEditorProps) {
  const { showToast } = useUiFeedback();
  // The version these edits started from: a newer one fetched meanwhile must end in a conflict,
  // not in saving over it or in dropping the edits.
  const [invoice] = useState(latest);
  const previewMutation = usePreviewInvoiceRevision(tenantId, officeId, invoice.id);
  const createMutation = useCreateInvoiceRevision(tenantId, officeId, invoice.id);

  const [original] = useState<RevisionDraft>(() => ({
    document: invoice.document,
    headerValues: invoice.headerValues,
    recipientName: invoice.clientId ? "" : (invoice.recipientName ?? ""),
    dueDate: invoice.dueDate ?? "",
    paymentTerms: invoice.paymentTerms ?? "",
    exchangeRate: invoice.exchangeRate ?? "",
  }));
  const history = useEditHistory<RevisionDraft>(() => original);
  const { document, headerValues, recipientName, dueDate, paymentTerms, exchangeRate } = history.value;
  const change = (patch: Partial<RevisionDraft>, group?: string) =>
    history.push({ ...history.value, ...patch }, group);
  const [refreshHeader, setRefreshHeader] = useState(false);
  const dirty = refreshHeader || !sameData(history.value, original);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const leave = useLeaveGuard(dirty, onCancel);

  const [preview, setPreview] = useState<InvoiceRevisionPreviewDto | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{
    code?: string;
    message: string;
    details: readonly { field?: string; message: string }[];
  } | null>(null);

  const capabilities = useMemo(() => toRevisionCapabilities(access), [access]);
  const canEdit = canUseEditMode(capabilities);
  const [mode, setMode] = useState<InvoiceMode>("fill");
  const [templateRows] = useState(() => templateRowsOf(latest));

  const { sources: fileSources, status: sourcesStatus } = useFileSources(
    tenantId,
    officeId,
    invoice.kind === "file",
  );
  const file = useOpsFile(tenantId, officeId, access.readFiles ? (invoice.fileId ?? "") : "").data;
  const editorValues = useMemo(() => {
    const resolved = resolvedHeaderValues(
      document,
      completeHeaderNumbers(document, headerValues),
      invoice.computed,
      file,
    );
    const rate = sanitizeTransientNumeric(exchangeRate);
    const expenses = invoice.computed?.expenseValues ?? {};
    return {
      ...fileSources,
      templateRows,
      headerValues: resolved,
      resolveExpenseCategory: (id: string) => expenses[id],
      invoiceFields: {
        number: invoiceNumber(invoice),
        issue_date: invoice.issueDate ?? "",
        due_date: dueDate,
        payment_terms: paymentTerms,
        ...(rate ? { exchange_rate: rate } : {}),
      },
      minorDigits: currencyExponent(invoice.currency),
      currency: invoice.currency,
      kind: invoice.kind,
    };
  }, [document, dueDate, exchangeRate, file, fileSources, headerValues, invoice, paymentTerms, templateRows]);

  const liveTotal = useMemo(() => {
    const result = computeDocument(
      engineDocumentFor(completeDocumentNumbers(document), editorValues.headerValues),
      {
        headerValues: editorValues.headerValues,
        templateRows,
        resolveExpenseCategory: editorValues.resolveExpenseCategory,
        invoiceFields: editorValues.invoiceFields,
        minorDigits: currencyExponent(invoice.currency),
      },
    );
    return result.ok ? result.value.totalMinor : null;
  }, [document, editorValues, invoice.currency, templateRows]);

  const editorProps = {
    document,
    history,
    onChange: (next: InvoiceDocument, group?: string) => change({ document: next }, group),
    values: editorValues,
    onChangeValues: (next: InvoiceDocumentValues) =>
      change(
        { headerValues: typedHeaderValues(document, next.headerValues ?? {}) },
        headerGroup(editorValues.headerValues, next.headerValues),
      ),
    capabilities,
  };

  const buildRequest = (): PreviewInvoiceRevisionRequest => {
    const text = (v: string) => v.trim() || null;
    return {
      lockVersion: invoice.lockVersion,
      refreshHeader,
      document: completeDocumentNumbers(document),
      headerValues: completeHeaderNumbers(document, headerValues),
      recipientName: invoice.clientId ? null : text(recipientName),
      dueDate: text(dueDate),
      paymentTerms: text(paymentTerms),
      exchangeRate: text(sanitizeTransientNumeric(exchangeRate)),
    };
  };

  const handleApiError = (err: unknown) => {
    if (isApiError(err)) {
      setErrorState({ code: err.code, message: err.message, details: err.details });
    } else {
      setErrorState({ message: "Could not process this revision. Try again.", details: [] });
    }
  };

  const handleReview = async () => {
    setErrorState(null);
    try {
      const result = await previewMutation.mutateAsync(buildRequest());
      setPreview(result);
      setReason("");
      setReasonError(null);
      setReviewOpen(true);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError("Enter a reason for this revision.");
      return;
    }
    setReasonError(null);
    setErrorState(null);
    try {
      const updated = await createMutation.mutateAsync({ ...buildRequest(), reason: trimmed });
      setReviewOpen(false);
      showToast(`Saved Revision ${updated.revisionNo}`, "success");
      onSaved(updated);
    } catch (err) {
      if (isApiError(err) && staleInvoiceTitle(err.code)) {
        setReviewOpen(false);
      }
      handleApiError(err);
    }
  };

  const staleTitle = staleInvoiceTitle(errorState?.code);
  const labels = { ...buildTokenLabels(invoice.document), ...buildTokenLabels(document) };
  const fieldError = (name: string) => errorState?.details.find((d) => d.field === name)?.message;

  return (
    <Stack gap="4">
      {errorState && (
        <Alert
          variant="danger"
          title={
            staleTitle ??
            (errorState.details.length > 0 ? "Could not check this revision" : errorState.message)
          }
          description={
            staleTitle
              ? "Your edits are still here. Reload to fetch the latest version (reloading discards unsaved edits)."
              : errorState.details.length > 0
                ? saveErrorReasons(errorState.details, document).join(" · ")
                : undefined
          }
          action={
            staleTitle ? (
              <Button size="sm" variant="secondary" onClick={() => void onReload()}>
                Reload
              </Button>
            ) : undefined
          }
        />
      )}

      <div className={styles.statusBar}>
        <span>Revising {invoiceNumber(invoice)} (changes are not saved until you confirm)</span>
        <span className={styles.total}>
          {liveTotal !== null ? formatMoney(liveTotal, invoice.currency) : "Total unavailable"}
        </span>
      </div>

      <Stack gap="3" className={styles.panel}>
        <DescriptionList
          items={[
            {
              label: invoice.clientId ? "Client (locked)" : "Recipient",
              value: invoice.clientId ? (invoice.billedTo ?? "Client") : (recipientName || "None"),
            },
            { label: "Issue date (locked)", value: invoice.issueDate ?? "—" },
          ]}
        />

        <div className={styles.formGrid}>
          {!invoice.clientId && (
            <Input
              label="Recipient name"
              value={recipientName}
              maxLength={200}
              error={fieldError("recipientName")}
              onChange={(e) => change({ recipientName: e.target.value }, "recipient")}
            />
          )}
          <Input
            type="date"
            label="Due date"
            value={dueDate}
            error={fieldError("dueDate")}
            onChange={(e) => change({ dueDate: e.target.value }, "dueDate")}
          />
          <Input
            label="Payment terms"
            value={paymentTerms}
            maxLength={500}
            error={fieldError("paymentTerms")}
            onChange={(e) => change({ paymentTerms: e.target.value }, "paymentTerms")}
          />
          <Input
            label="Exchange rate"
            value={exchangeRate}
            inputMode="decimal"
            error={fieldError("exchangeRate")}
            onChange={(e) => change({ exchangeRate: e.target.value }, "exchangeRate")}
            onBlur={() => {
              const complete = sanitizeTransientNumeric(exchangeRate);
              if (complete !== exchangeRate) change({ exchangeRate: complete }, "exchangeRate");
            }}
          />
        </div>

        <Checkbox
          label={invoice.kind === "file" ? "Refresh file values" : "Refresh client and header details"}
          description={
            invoice.kind === "file"
              ? "Also takes the client details and expense totals as they are now. The differences show before you save."
              : undefined
          }
          checked={refreshHeader}
          onChange={(e) => setRefreshHeader(e.target.checked)}
        />
      </Stack>

      {invoice.kind === "file" ? <FileSourcesAlert {...sourcesStatus} /> : null}
      <InvoiceModeTabs
        modes={canEdit ? ["fill", "edit"] : ["fill"]}
        active={mode}
        onChange={setMode}
      />
      {canEdit && mode === "edit" ? (
        <InvoiceDocumentEditor {...editorProps} documentKey={invoice.id} />
      ) : (
        <InvoiceDocumentFill {...editorProps} />
      )}

      <div className={styles.modalActions}>
        <Button type="button" variant="secondary" onClick={() => (dirty ? setConfirmCancel(true) : onCancel())} disabled={previewMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="button"
          loading={previewMutation.isPending}
          onClick={() => void handleReview()}
        >
          Review & save revision
        </Button>
      </div>

      <ConfirmDialog
        open={confirmCancel || leave.asking}
        onClose={() => {
          setConfirmCancel(false);
          leave.stay();
        }}
        onConfirm={() => (leave.asking ? leave.go() : onCancel())}
        title="Discard this revision?"
        description="Your changes to this invoice are not saved and will be lost."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="danger"
      />

      <RevisionReviewModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        preview={preview}
        previousTotalMinor={invoice.totalMinor}
        currency={invoice.currency}
        labels={labels}
        reason={reason}
        reasonError={reasonError}
        onReasonChange={(next) => {
          setReason(next);
          setReasonError(null);
        }}
        error={errorState?.message ?? null}
        saving={createMutation.isPending}
        onSubmit={(e) => void handleSave(e)}
      />
    </Stack>
  );
}
