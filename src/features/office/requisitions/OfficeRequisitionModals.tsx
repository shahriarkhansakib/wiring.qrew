"use client";

import React from "react";
import { Alert, Button, Input, Modal, Select, Textarea } from "@/components/ui";
import type { CurrencyCode, FileDto, RequisitionDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import {
  buildLinkedFileOptions,
  extractApiErrors,
  type SelectedFileOption,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";

interface CreateRequisitionModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  purpose: string;
  onPurposeChange: (val: string) => void;
  amountInput: string;
  onAmountInputChange: (val: string) => void;
  selectedFile: SelectedFileOption | null;
  onFileIdChange: (val: string) => void;
  files: readonly FileDto[];
  canReadFiles: boolean;
  fileSearch: string;
  onFileSearchChange: (val: string) => void;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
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
  selectedFile,
  onFileIdChange,
  files,
  canReadFiles,
  fileSearch,
  onFileSearchChange,
  officeCurrency,
  currencyReady,
  amountError,
  createError,
  isPending,
}: CreateRequisitionModalProps) {
  const createErr = extractApiErrors(createError);

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={isPending}
      title="New Requisition"
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-requisition-form"
            variant="primary"
            disabled={!currencyReady || isPending}
            loading={isPending}
          >
            Submit
          </Button>
        </div>
      }
    >
      <form id="create-requisition-form" className={styles.formGrid} onSubmit={onSubmit}>
        {createErr.formError ? (
          <Alert variant="danger" title="Submission failed" description={createErr.formError} />
        ) : null}
        <Input
          label="Purpose"
          required
          disabled={isPending}
          value={purpose}
          error={createErr.fieldErrors.purpose}
          onChange={(e) => onPurposeChange(e.target.value)}
          placeholder="Port clearance fees"
        />
        <Input
          label={officeCurrency ? `Amount (${officeCurrency})` : "Amount"}
          required
          disabled={!currencyReady || isPending}
          value={amountInput}
          error={amountError ?? createErr.fieldErrors.amountMinor}
          onChange={(e) => onAmountInputChange(e.target.value)}
          placeholder="250.00"
        />
        {canReadFiles ? (
          <>
            <Input
              label="Search Files (Optional)"
              disabled={isPending}
              value={fileSearch}
              onChange={(e) => onFileSearchChange(e.target.value)}
              placeholder="Search by file number or title"
            />
            <Select
              label="Linked File (Optional)"
              disabled={isPending}
              value={selectedFile?.id ?? ""}
              error={createErr.fieldErrors.fileId}
              options={buildLinkedFileOptions(files, selectedFile)}
              onChange={(e) => onFileIdChange(e.target.value)}
            />
          </>
        ) : null}
      </form>
    </Modal>
  );
}

interface ApproveRequisitionModalProps {
  target: RequisitionDto | null;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  approvedAmountInput: string;
  onApprovedAmountChange: (val: string) => void;
  /** The amount above the request the person was just asked about, or null. */
  aboveRequestMinor: number | null;
  note: string;
  onNoteChange: (val: string) => void;
  amountError: string | null;
  approveError: unknown;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}

export function ApproveRequisitionModal({
  target,
  officeCurrency,
  currencyReady,
  approvedAmountInput,
  onApprovedAmountChange,
  aboveRequestMinor,
  note,
  onNoteChange,
  amountError,
  approveError,
  onClose,
  onSubmit,
  isPending,
}: ApproveRequisitionModalProps) {
  const err = extractApiErrors(approveError);

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Approve ${target?.number ?? ""}`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="approve-requisition-form"
            variant="primary"
            disabled={!currencyReady}
            loading={isPending}
          >
            {aboveRequestMinor !== null
              ? `Approve ${formatMoneyOrNeutral(aboveRequestMinor, officeCurrency)}`
              : "Confirm Approve"}
          </Button>
        </div>
      }
    >
      <form id="approve-requisition-form" className={styles.formGrid} onSubmit={onSubmit}>
        {err.formError ? (
          <Alert variant="danger" title="Approval failed" description={err.formError} />
        ) : null}
        {target && aboveRequestMinor !== null ? (
          <Alert
            variant="warning"
            title="More than was requested"
            description={`You are approving ${formatMoneyOrNeutral(aboveRequestMinor, officeCurrency)}, but ${formatMoneyOrNeutral(target.requestedAmountMinor, officeCurrency)} was requested. Press the button again to go ahead.`}
          />
        ) : null}
        {target ? (
          <p className={styles.muted}>
            Requested: {formatMoneyOrNeutral(target.requestedAmountMinor, officeCurrency)} —{" "}
            {target.purpose}
          </p>
        ) : null}
        <Input
          label={officeCurrency ? `Approved Amount (${officeCurrency}, Optional)` : "Approved Amount (Optional)"}
          disabled={!currencyReady}
          value={approvedAmountInput}
          error={amountError ?? err.fieldErrors.approvedAmountMinor}
          onChange={(e) => onApprovedAmountChange(e.target.value)}
          placeholder="Leave blank to approve full requested amount"
        />
        <Textarea
          label="Note (Optional)"
          value={note}
          error={err.fieldErrors.note}
          onChange={(e) => onNoteChange(e.target.value)}
          placeholder="Approval note"
        />
      </form>
    </Modal>
  );
}

interface RejectRequisitionModalProps {
  target: RequisitionDto | null;
  rejectionReason: string;
  onReasonChange: (val: string) => void;
  rejectError: unknown;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
}

export function RejectRequisitionModal({
  target,
  rejectionReason,
  onReasonChange,
  rejectError,
  onClose,
  onConfirm,
  isPending,
}: RejectRequisitionModalProps) {
  const err = extractApiErrors(rejectError);

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Reject ${target?.number ?? ""}`}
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
      <div className={styles.formGrid}>
        {err.formError ? (
          <Alert variant="danger" title="Rejection failed" description={err.formError} />
        ) : null}
        <Textarea
          label="Rejection Reason"
          required
          value={rejectionReason}
          error={err.fieldErrors.reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Explain why this requisition is rejected"
        />
      </div>
    </Modal>
  );
}
