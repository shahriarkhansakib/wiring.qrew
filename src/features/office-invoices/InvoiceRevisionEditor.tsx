"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useCreateInvoiceRevision, usePreviewInvoiceRevision, useOpsFile } from "@/api";
import { FileSourcesAlert, InvoiceDocumentEditor, useFileSources } from "@/components/invoice-document";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  DescriptionList,
  Input,
  Modal,
  Stack,
  Textarea,
} from "@/components/ui";
import type {
  InvoiceDifference,
  InvoiceDocument,
  InvoiceDto,
  InvoiceHeaderValues,
  InvoiceRevisionPreviewDto,
  PreviewInvoiceRevisionRequest,
} from "@/contracts/qrew1/invoices";
import { computeDocument } from "@/lib/formula";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import { currencyExponent, formatMoney } from "@/lib/money";
import { typedHeaderValues , resolvedHeaderValues } from "./draft-state";
import { invoiceNumber, toRevisionCapabilities , blockingProblems } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";
import type { useInvoiceAccess } from "./useInvoiceAccess";

interface InvoiceRevisionEditorProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoice: InvoiceDto;
  readonly access: ReturnType<typeof useInvoiceAccess>;
  readonly onSaved: (updated: InvoiceDto) => void;
  readonly onCancel: () => void;
  readonly onReload: () => Promise<boolean>;
}

const DIFF_LABELS: Record<InvoiceDifference["kind"], string> = {
  added: "Added",
  removed: "Removed",
  changed: "Changed",
};

const DIFF_VARIANTS = {
  added: "success",
  removed: "danger",
  changed: "info",
} as const;

export function InvoiceRevisionEditor({
  tenantId,
  officeId,
  invoice,
  access,
  onSaved,
  onCancel,
  onReload,
}: InvoiceRevisionEditorProps) {
  const { showToast } = useUiFeedback();
  const previewMutation = usePreviewInvoiceRevision(tenantId, officeId, invoice.id);
  const createMutation = useCreateInvoiceRevision(tenantId, officeId, invoice.id);

  const [document, setDocument] = useState<InvoiceDocument>(invoice.document);
  const [headerValues, setHeaderValues] = useState<InvoiceHeaderValues>(invoice.headerValues);
  const [recipientName, setRecipientName] = useState<string>(
    invoice.clientId ? "" : (invoice.recipientName ?? ""),
  );
  const [dueDate, setDueDate] = useState<string>(invoice.dueDate ?? "");
  const [paymentTerms, setPaymentTerms] = useState<string>(invoice.paymentTerms ?? "");
  const [exchangeRate, setExchangeRate] = useState<string>(invoice.exchangeRate ?? "");
  const [refreshHeader, setRefreshHeader] = useState(false);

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

  const { sources: fileSources, status: sourcesStatus } = useFileSources(
    tenantId,
    officeId,
    invoice.kind === "file",
  );
  const file = useOpsFile(tenantId, officeId, access.readFiles ? (invoice.fileId ?? "") : "").data;
  const editorValues = useMemo(() => {
    const resolved = resolvedHeaderValues(document, headerValues, invoice.computed, file);
    const expenses = invoice.computed?.expenseValues ?? {};
    return {
      ...fileSources,
      headerValues: resolved,
      resolveExpenseCategory: (id: string) => expenses[id],
      invoiceFields: {
        number: invoiceNumber(invoice),
        issue_date: invoice.issueDate ?? "",
        due_date: dueDate,
        payment_terms: paymentTerms,
        ...(exchangeRate ? { exchange_rate: exchangeRate } : {}),
      },
      minorDigits: currencyExponent(invoice.currency),
      currency: invoice.currency,
      kind: invoice.kind,
    };
  }, [document, dueDate, exchangeRate, file, fileSources, headerValues, invoice, paymentTerms]);

  const liveTotal = useMemo(() => {
    const result = computeDocument(engineDocumentFor(document, editorValues.headerValues), {
      headerValues: editorValues.headerValues,
      resolveExpenseCategory: editorValues.resolveExpenseCategory,
      invoiceFields: editorValues.invoiceFields,
      minorDigits: currencyExponent(invoice.currency),
    });
    return result.ok ? result.value.totalMinor : null;
  }, [document, editorValues, invoice.currency]);

  const buildRequest = (): PreviewInvoiceRevisionRequest => {
    const text = (v: string) => v.trim() || null;
    return {
      lockVersion: invoice.lockVersion,
      refreshHeader,
      document,
      headerValues,
      recipientName: invoice.clientId ? null : text(recipientName),
      dueDate: text(dueDate),
      paymentTerms: text(paymentTerms),
      exchangeRate: text(exchangeRate),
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
      if (isApiError(err) && err.code === "INVOICE_VERSION_CONFLICT") {
        setReviewOpen(false);
      }
      handleApiError(err);
    }
  };

  const fieldError = (name: string) => errorState?.details.find((d) => d.field === name)?.message;

  return (
    <Stack gap="4">
      {errorState && (
        <Alert
          variant="danger"
          title={
            errorState.code === "INVOICE_VERSION_CONFLICT"
              ? "Someone else changed this invoice"
              : errorState.message
          }
          description={
            errorState.code === "INVOICE_VERSION_CONFLICT"
              ? "Your edits are still here. Reload to fetch the latest version (reloading discards unsaved edits)."
              : errorState.details.length > 0
                ? errorState.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).join(" · ")
                : undefined
          }
          action={
            errorState.code === "INVOICE_VERSION_CONFLICT" ? (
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
              onChange={(e) => setRecipientName(e.target.value)}
            />
          )}
          <Input
            type="date"
            label="Due date"
            value={dueDate}
            error={fieldError("dueDate")}
            onChange={(e) => setDueDate(e.target.value)}
          />
          <Input
            label="Payment terms"
            value={paymentTerms}
            maxLength={500}
            error={fieldError("paymentTerms")}
            onChange={(e) => setPaymentTerms(e.target.value)}
          />
          <Input
            label="Exchange rate"
            value={exchangeRate}
            inputMode="decimal"
            error={fieldError("exchangeRate")}
            onChange={(e) => setExchangeRate(e.target.value)}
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
      <InvoiceDocumentEditor
        document={document}
        onChange={setDocument}
        values={editorValues}
        onChangeValues={(next) =>
          setHeaderValues(typedHeaderValues(document, next.headerValues ?? {}))
        }
        capabilities={capabilities}
      />

      <div className={styles.modalActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={previewMutation.isPending}>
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

      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review revision"
        description="Confirm the changes and enter a reason before saving."
        size="lg"
      >
        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="4">
            <DescriptionList
              items={[
                { label: "Previous total", value: formatMoney(invoice.totalMinor, invoice.currency) },
                {
                  label: "New total",
                  value: preview?.computed
                    ? formatMoney(preview.computed.totalMinor, invoice.currency)
                    : "Unavailable",
                },
              ]}
            />

            {preview && preview.problems.length > 0 && (
              <Alert
                variant={preview.computed ? "warning" : "danger"}
                title="Fix formula errors before saving"
                description={preview.problems.map((p) => p.message).join(" · ")}
              />
            )}

            {preview && preview.differences.length > 0 ? (
              <ul className={styles.differences}>
                {preview.differences.map((diff, index) => (
                  <li key={`${diff.target}-${diff.id ?? index}`} className={styles.difference}>
                    <div className={styles.diffHeader}>
                      <Badge variant={DIFF_VARIANTS[diff.kind]}>{DIFF_LABELS[diff.kind]}</Badge>
                      <strong>{diff.label}</strong>
                    </div>
                    {diff.before !== null && (
                      <span className={styles.lost}>Before: {diff.before}</span>
                    )}
                    {diff.after !== null && <span>After: {diff.after}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <Alert
                variant="info"
                title="No differences detected"
                description="Make at least one change before saving a revision."
              />
            )}

            {errorState && reviewOpen && (
              <Alert variant="danger" title={errorState.message} />
            )}

            <Textarea
              label="Reason"
              value={reason}
              maxLength={500}
              rows={3}
              placeholder="Why is this revision needed?"
              error={reasonError ?? undefined}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError(null);
              }}
              required
            />

            <div className={styles.modalActions}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReviewOpen(false)}
                disabled={createMutation.isPending}
              >
                Back to editing
              </Button>
              <Button
                type="submit"
                disabled={
                  !preview?.computed ||
                  blockingProblems(preview.problems).length > 0 ||
                  preview.computed.totalMinor < 0 ||
                  preview.differences.length === 0 ||
                  createMutation.isPending
                }
                loading={createMutation.isPending}
              >
                Save revision
              </Button>
            </div>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
