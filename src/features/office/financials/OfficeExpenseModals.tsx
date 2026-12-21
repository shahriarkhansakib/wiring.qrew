"use client";

import React from "react";
import { Alert, Button, Input, Modal, Select, Textarea } from "@/components/ui";
import type {
  CurrencyCode,
  CustomerDto,
  ExpenseCategoryDto,
  ExpenseDto,
  FileDto,
} from "@/contracts";
import { formatMoney } from "@/lib/money";
import { extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";

interface CreateExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  officeCurrency: CurrencyCode;
  categoryId: string;
  onCategoryIdChange: (val: string) => void;
  categories: readonly ExpenseCategoryDto[];
  description: string;
  onDescriptionChange: (val: string) => void;
  amountInput: string;
  onAmountInputChange: (val: string) => void;
  spentOn: string;
  onSpentOnChange: (val: string) => void;
  todayIso: string;
  fileId: string;
  onFileIdChange: (val: string) => void;
  files: readonly FileDto[];
  canReadFiles: boolean;
  clientId: string;
  onClientIdChange: (val: string) => void;
  clients: readonly CustomerDto[];
  canReadClients: boolean;
  amountError: string | null;
  spentOnError: string | null;
  createError: unknown;
  isPending: boolean;
}

export function CreateExpenseModal({
  open,
  onClose,
  onSubmit,
  officeCurrency,
  categoryId,
  onCategoryIdChange,
  categories,
  description,
  onDescriptionChange,
  amountInput,
  onAmountInputChange,
  spentOn,
  onSpentOnChange,
  todayIso,
  fileId,
  onFileIdChange,
  files,
  canReadFiles,
  clientId,
  onClientIdChange,
  clients,
  canReadClients,
  amountError,
  spentOnError,
  createError,
  isPending,
}: CreateExpenseModalProps) {
  const err = extractApiErrors(createError);
  const activeCategories = categories.filter((c) => c.status === "active");

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record Expense"
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-expense-form"
            variant="primary"
            disabled={activeCategories.length === 0}
            loading={isPending}
          >
            Save Expense
          </Button>
        </div>
      }
    >
      <form id="create-expense-form" className={styles.formGrid} onSubmit={onSubmit}>
        {err.formError ? (
          <Alert variant="danger" title="Save failed" description={err.formError} />
        ) : null}
        {activeCategories.length === 0 ? (
          <Alert
            variant="info"
            title="No active expense categories"
            description="Create an expense category in Configuration Center → Expenses before recording expenses."
          />
        ) : null}
        <Select
          label="Category"
          required
          value={categoryId}
          error={err.fieldErrors.categoryId}
          options={[
            { value: "", label: "Select category..." },
            ...activeCategories.map((c) => ({
              value: c.id,
              label: `${c.name} (EXP_${c.token})`,
            })),
          ]}
          onChange={(e) => onCategoryIdChange(e.target.value)}
        />
        <Input
          label={`Amount (${officeCurrency})`}
          required
          value={amountInput}
          error={amountError ?? err.fieldErrors.amountMinor}
          onChange={(e) => onAmountInputChange(e.target.value)}
          placeholder="120.00"
        />
        <Input
          label="Description"
          required
          value={description}
          error={err.fieldErrors.description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder="Customs documentation fee"
        />
        <Input
          label="Spent On"
          type="date"
          required
          max={todayIso}
          value={spentOn}
          error={spentOnError ?? err.fieldErrors.spentOn}
          onChange={(e) => onSpentOnChange(e.target.value)}
        />
        {canReadFiles ? (
          <Select
            label="Linked File (Optional)"
            value={fileId}
            error={err.fieldErrors.fileId}
            options={[
              { value: "", label: "None" },
              ...files.map((f) => ({
                value: f.id,
                label: `${f.displayNumber} — ${f.title}`,
              })),
            ]}
            onChange={(e) => onFileIdChange(e.target.value)}
          />
        ) : null}
        {canReadClients ? (
          <Select
            label="Client (Optional)"
            value={clientId}
            error={err.fieldErrors.clientId}
            options={[
              { value: "", label: "None" },
              ...clients.map((c) => ({
                value: c.id,
                label: c.name,
              })),
            ]}
            onChange={(e) => onClientIdChange(e.target.value)}
          />
        ) : null}
      </form>
    </Modal>
  );
}

interface VoidExpenseModalProps {
  target: ExpenseDto | null;
  officeCurrency: CurrencyCode;
  reason: string;
  onReasonChange: (val: string) => void;
  voidError: unknown;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
}

export function VoidExpenseModal({
  target,
  officeCurrency,
  reason,
  onReasonChange,
  voidError,
  onClose,
  onConfirm,
  isPending,
}: VoidExpenseModalProps) {
  const err = extractApiErrors(voidError);

  return (
    <Modal
      open={Boolean(target)}
      onClose={onClose}
      title={`Void ${target?.number ?? ""}`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={isPending}
            disabled={!reason.trim()}
            onClick={onConfirm}
          >
            Confirm Void
          </Button>
        </div>
      }
    >
      <div className={styles.formGrid}>
        {err.formError ? (
          <Alert variant="danger" title="Void failed" description={err.formError} />
        ) : null}
        {target ? (
          <p className={styles.muted}>
            Voiding {target.number} ({formatMoney(target.amountMinor, officeCurrency)}) will post a
            reversing credit entry to the wallet.
          </p>
        ) : null}
        <Textarea
          label="Void Reason"
          required
          value={reason}
          error={err.fieldErrors.reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Explain why this expense is being voided"
        />
      </div>
    </Modal>
  );
}
