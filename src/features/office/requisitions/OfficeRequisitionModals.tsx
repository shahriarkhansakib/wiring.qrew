"use client";

import React from "react";
import { Alert, Button, Input, Modal, Select, Textarea } from "@/components/ui";
import type { CurrencyCode, OfficeFileDto, OfficeRequisitionDto } from "@/contracts";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { useTerms } from "@/lib/terms";

interface CreateRequisitionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  purpose: string;
  onPurposeChange: (val: string) => void;
  amountInput: string;
  onAmountInputChange: (val: string) => void;
  fileId: string;
  onFileIdChange: (val: string) => void;
  files: readonly OfficeFileDto[];
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  settingsError: unknown;
  isSettingsError: boolean;
  onRetrySettings: () => void;
  amountError: string | null;
  createError: unknown;
  isPending: boolean;
}

export function CreateRequisitionModal({
  open,
  onClose,
  onSubmit,
  purpose,
  onPurposeChange,
  amountInput,
  onAmountInputChange,
  fileId,
  onFileIdChange,
  files,
  officeCurrency,
  currencyReady,
  settingsError,
  isSettingsError,
  onRetrySettings,
  amountError,
  createError,
  isPending,
}: CreateRequisitionModalProps) {
  const terms = useTerms();
  const createErr = extractApiErrors(createError);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Requisition"
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-requisition-form"
            variant="primary"
            disabled={!currencyReady}
            loading={isPending}
          >
            Submit
          </Button>
        </div>
      }
    >
      <form id="create-requisition-form" className={styles.formGrid} onSubmit={onSubmit}>
        {isSettingsError ? (
          <OfficeQueryErrorAlert
            title={`Failed to load ${terms.office} settings`}
            error={settingsError}
            onRetry={onRetrySettings}
          />
        ) : null}
        {createErr.formError ? (
          <Alert variant="danger" title="Submission failed" description={createErr.formError} />
        ) : null}
        <Input
          label="Purpose"
          required
          disabled={!currencyReady}
          value={purpose}
          error={createErr.fieldErrors.purpose}
          onChange={(e) => onPurposeChange(e.target.value)}
          placeholder="Port clearance fees"
        />
        <Input
          label={`Amount (${officeCurrency ?? "Loading..."})`}
          required
          disabled={!currencyReady}
          value={amountInput}
          error={amountError ?? createErr.fieldErrors.amountMinor}
          onChange={(e) => onAmountInputChange(e.target.value)}
          placeholder="250.00"
        />
        <Select
          label="Linked File (Optional)"
          disabled={!currencyReady}
          value={fileId}
          options={[
            { value: "", label: "None" },
            ...files.map((f) => ({
              value: f.id,
              label: `${f.fileCode} — ${f.title}`,
            })),
          ]}
          onChange={(e) => onFileIdChange(e.target.value)}
        />
      </form>
    </Modal>
  );
}

interface RejectRequisitionModalProps {
  target: OfficeRequisitionDto | null;
  rejectionReason: string;
  onReasonChange: (val: string) => void;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
}

export function RejectRequisitionModal({
  target,
  rejectionReason,
  onReasonChange,
  onClose,
  onConfirm,
  isPending,
}: RejectRequisitionModalProps) {
  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Reject ${target?.requisitionNo ?? ""}`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={isPending}
            disabled={!rejectionReason.trim()}
            onClick={onConfirm}
          >
            Confirm Reject
          </Button>
        </div>
      }
    >
      <Textarea
        label="Rejection Reason"
        required
        value={rejectionReason}
        onChange={(e) => onReasonChange(e.target.value)}
        placeholder="Explain why this requisition is rejected"
      />
    </Modal>
  );
}
