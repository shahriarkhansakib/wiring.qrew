"use client";

import React from "react";
import {
  Alert,
  Badge,
  Button,
  DescriptionList,
  Modal,
  Stack,
  Textarea,
} from "@/components/ui";
import type { InvoiceDifference, InvoiceRevisionPreviewDto } from "@/contracts/qrew1/invoices";
import { formatMoney } from "@/lib/money";
import { blockingProblems, describeDifference } from "./invoice-helpers";
import styles from "./OfficeInvoices.module.css";

interface RevisionReviewModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly preview: InvoiceRevisionPreviewDto | null;
  readonly previousTotalMinor: number;
  readonly currency: string;
  /** Names of the tokens in the differences. */
  readonly labels: Readonly<Record<string, string>>;
  readonly reason: string;
  readonly reasonError: string | null;
  readonly onReasonChange: (reason: string) => void;
  readonly error: string | null;
  readonly saving: boolean;
  readonly onSubmit: (event: React.FormEvent) => void;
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

/** Every difference and both totals, before a revision is saved with its reason. */
export function RevisionReviewModal({
  open,
  onClose,
  preview,
  previousTotalMinor,
  currency,
  labels,
  reason,
  reasonError,
  onReasonChange,
  error,
  saving,
  onSubmit,
}: RevisionReviewModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Review revision"
      description="Confirm the changes and enter a reason before saving."
      size="lg"
    >
      <form onSubmit={onSubmit}>
        <Stack gap="4">
          <DescriptionList
            items={[
              { label: "Previous total", value: formatMoney(previousTotalMinor, currency) },
              {
                label: "New total",
                value: preview?.computed
                  ? formatMoney(preview.computed.totalMinor, currency)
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

          {preview && preview.formulaWarnings.length > 0 ? (
            <Alert
              variant="warning"
              title="Check this before you save"
              description={[...new Set(preview.formulaWarnings.map((w) => `${w.message}.`))].join(" ")}
            />
          ) : null}

          {preview && preview.differences.length > 0 ? (
            <ul className={styles.differences}>
              {preview.differences.map((diff, index) => {
                const text = describeDifference(diff, labels);
                return (
                  <li key={`${diff.target}-${diff.id ?? index}`} className={styles.difference}>
                    <div className={styles.diffHeader}>
                      <Badge variant={DIFF_VARIANTS[diff.kind]}>{DIFF_LABELS[diff.kind]}</Badge>
                      <strong>{diff.label}</strong>
                    </div>
                    {text.before !== null && (
                      <span className={styles.lost}>Before: {text.before}</span>
                    )}
                    {text.after !== null && <span>After: {text.after}</span>}
                    {text.note ? <span className={styles.hintText}>{text.note}</span> : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <Alert
              variant="info"
              title="No differences detected"
              description="Make at least one change before saving a revision."
            />
          )}

          {error ? <Alert variant="danger" title={error} /> : null}

          <Textarea
            label="Reason"
            value={reason}
            maxLength={500}
            rows={3}
            placeholder="Why is this revision needed?"
            error={reasonError ?? undefined}
            onChange={(e) => onReasonChange(e.target.value)}
            required
          />

          <div className={styles.modalActions}>
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={saving}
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
                saving
              }
              loading={saving}
            >
              Save revision
            </Button>
          </div>
        </Stack>
      </form>
    </Modal>
  );
}
