"use client";

import React, { useState } from "react";
import { isApiError, useIssueInvoice } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, DescriptionList, Input, Modal, Stack } from "@/components/ui";
import type { ComputedInvoice, InvoiceDto, InvoiceProblem } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { blockingProblems, problemLocationSummary, staleInvoiceTitle, todayIsoDate } from "./invoice-helpers";
import { InvoiceWarnings } from "./InvoiceWarnings";
import styles from "./OfficeInvoices.module.css";

interface IssueInvoiceModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly tenantId: string;
  readonly officeId: string;
  readonly invoiceId: string;
  readonly lockVersion: number;
  readonly recipientName: string | null;
  readonly dueDate: string | null;
  readonly currency: string;
  readonly computed: ComputedInvoice | null;
  readonly problems: readonly InvoiceProblem[];
  /** What to look at first; the person may issue anyway. */
  readonly warnings: readonly string[];
  readonly onIssued: (issued: InvoiceDto) => void;
  readonly onJumpToProblem?: (problem: InvoiceProblem) => void;
  readonly onReload?: () => void;
}

export function IssueInvoiceModal({
  open,
  onClose,
  tenantId,
  officeId,
  invoiceId,
  lockVersion,
  recipientName,
  dueDate,
  currency,
  computed,
  problems,
  warnings,
  onIssued,
  onJumpToProblem,
  onReload,
}: IssueInvoiceModalProps) {
  const { showToast } = useUiFeedback();
  const issue = useIssueInvoice(tenantId, officeId, invoiceId);
  const today = todayIsoDate();
  const [issueDate, setIssueDate] = useState(today);
  const [dateError, setDateError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{
    code?: string;
    message: string;
    details: readonly { field?: string; message: string }[];
  } | null>(null);

  const handleClose = () => {
    setIssueDate(todayIsoDate());
    setDateError(null);
    setSubmitError(null);
    onClose();
  };

  const hasFormulaBlockers = !computed || blockingProblems(problems).length > 0;
  const isNegative = computed ? computed.totalMinor < 0 : false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDateError(null);
    setSubmitError(null);

    if (!issueDate) {
      setDateError("Choose an issue date.");
      return;
    }
    if (issueDate > today) {
      setDateError("The issue date cannot be in the future.");
      return;
    }
    if (dueDate && dueDate < issueDate) {
      setDateError(`The due date (${dueDate}) cannot be before the issue date.`);
      return;
    }

    try {
      const result = await issue.mutateAsync({ lockVersion, issueDate });
      showToast(`Issued ${result.issuedNumber ?? result.draftNumber}`, "success");
      onIssued(result);
      onClose();
    } catch (err) {
      if (isApiError(err)) {
        const fieldIssue = err.details.find((d) => d.field === "issueDate");
        if (fieldIssue) setDateError(fieldIssue.message);
        setSubmitError({ code: err.code, message: err.message, details: err.details });
      } else {
        setSubmitError({ message: "Could not issue this invoice. Try again.", details: [] });
      }
    }
  };

  const totalText = computed ? formatMoney(computed.totalMinor, currency) : "Unavailable";

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Issue invoice"
      description="Issuing assigns the final invoice number, locks the snapshot, and posts the charge."
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <Stack gap="4">
          <DescriptionList
            items={[
              { label: "Recipient", value: recipientName ?? "No recipient" },
              { label: "Total", value: totalText },
              ...(dueDate ? [{ label: "Due date", value: dueDate }] : []),
            ]}
          />

          {hasFormulaBlockers ? null : <InvoiceWarnings warnings={warnings} />}
          {hasFormulaBlockers && (
            <Stack gap="2">
              <Alert
                variant="danger"
                title="Fix formula errors before issuing"
                description={problems.length > 0 ? undefined : "This draft cannot be computed yet."}
              />
              {problems.length > 0 && (
                <ul className={styles.problemList}>
                  {problems.map((problem, index) => (
                    <li key={`${problem.code}-${index}`} className={styles.problemItem}>
                      <span>
                        <strong>{problemLocationSummary(problem)}:</strong> {problem.message}
                      </span>
                      {onJumpToProblem && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            onClose();
                            onJumpToProblem(problem);
                          }}
                        >
                          Go to place
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Stack>
          )}

          {isNegative && (
            <Alert
              variant="danger"
              title="Negative total cannot be issued"
              description="Adjust the line items or charges so the invoice total is zero or positive."
            />
          )}

          {submitError && (
            <Stack gap="2">
              <Alert
                variant="danger"
                title={staleInvoiceTitle(submitError.code) ?? submitError.message}
                action={
                  staleInvoiceTitle(submitError.code) && onReload ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        onClose();
                        onReload();
                      }}
                    >
                      Reload
                    </Button>
                  ) : undefined
                }
              />
              {submitError.details.length > 0 && (
                <ul className={styles.problemList}>
                  {submitError.details.map((detail, idx) => (
                    <li key={idx}>
                      {detail.field ? `${detail.field}: ` : ""}
                      {detail.message}
                    </li>
                  ))}
                </ul>
              )}
            </Stack>
          )}

          <Input
            type="date"
            label="Issue date"
            value={issueDate}
            max={today}
            error={dateError ?? undefined}
            onChange={(e) => {
              setIssueDate(e.target.value);
              setDateError(null);
            }}
            required
          />

          <div className={styles.modalActions}>
            <Button type="button" variant="secondary" onClick={handleClose} disabled={issue.isPending}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={hasFormulaBlockers || isNegative || issue.isPending}
              loading={issue.isPending}
            >
              {warnings.length > 0 ? "Issue anyway" : "Issue invoice"}
            </Button>
          </div>
        </Stack>
      </form>
    </Modal>
  );
}
