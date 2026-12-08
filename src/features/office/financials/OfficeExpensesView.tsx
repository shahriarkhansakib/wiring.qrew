"use client";

import React, { useState } from "react";
import {
  useArchiveOfficeExpense,
  useCreateOfficeExpense,
  useOfficeExpenses,
  useOfficeFiles,
  useOfficeSettings,
} from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  Modal,
  SegmentedPills,
  Select,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, OfficeExpenseDto, OfficeRecordLifecycleStatus } from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";

export function OfficeExpensesView({ officeId }: { officeId: string }) {
  const [lifecycleStatus, setLifecycleStatus] = useState<OfficeRecordLifecycleStatus>("active");
  const [createOpen, setCreateOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [fileId, setFileId] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const expensesQuery = useOfficeExpenses(officeId, { lifecycleStatus });
  const settingsQuery = useOfficeSettings(officeId);
  const filesQuery = useOfficeFiles(officeId, { lifecycleStatus: "active" });
  const createMutation = useCreateOfficeExpense(officeId);
  const archiveMutation = useArchiveOfficeExpense(officeId);

  const officeCurrency: CurrencyCode = (settingsQuery.data?.currency ?? "USD") as CurrencyCode;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAmountError(null);
    const parsed = parseMajorInput(amountInput, officeCurrency);
    if (!parsed.ok || parsed.minor <= 0) {
      setAmountError("Enter a valid positive amount.");
      return;
    }
    try {
      await createMutation.mutateAsync({
        description: description.trim(),
        amountMinor: parsed.minor,
        fileId: fileId || null,
      });
      setDescription("");
      setAmountInput("");
      setFileId("");
      setCreateOpen(false);
    } catch {
      // surfaced via createMutation.error
    }
  };

  const handleArchive = async (expense: OfficeExpenseDto) => {
    setActionError(null);
    try {
      await archiveMutation.mutateAsync({
        expenseId: expense.id,
        body: { archived: expense.lifecycleStatus !== "archived" },
      });
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to update expense.");
    }
  };

  const columns: DataTableColumn<OfficeExpenseDto>[] = [
    {
      key: "recordNo",
      header: "Record #",
      render: (row) => <span className={styles.mono}>{row.recordNo}</span>,
    },
    {
      key: "spentByName",
      header: "Spent By",
      render: (row) => row.spentByName,
    },
    {
      key: "fileLabel",
      header: "File",
      render: (row) => row.fileLabel ?? "—",
    },
    {
      key: "description",
      header: "Description",
      render: (row) => row.description,
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      render: (row) => formatMoney(row.amountMinor, row.currency),
    },
    {
      key: "lifecycleStatus",
      header: "Status",
      render: (row) => (
        <Badge variant={row.lifecycleStatus === "active" ? "success" : "neutral"}>
          {row.lifecycleStatus}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (row) =>
        row.lifecycleStatus === "active" ? (
          <Button
            size="sm"
            variant="danger-soft"
            loading={archiveMutation.isPending}
            onClick={() => handleArchive(row)}
          >
            Void / Archive
          </Button>
        ) : (
          <span className={styles.muted}>Reversed</span>
        ),
    },
  ];

  const createErr = extractApiErrors(createMutation.error);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Expenses</h1>
          <p className={styles.subtitle}>
            Record expenses against files and debit staff wallets automatically.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          Record Expense
        </Button>
      </div>

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={lifecycleStatus}
          onChange={(v) => setLifecycleStatus(v as OfficeRecordLifecycleStatus)}
          options={[
            { id: "active", label: "Active" },
            { id: "archived", label: "Archived" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

      {expensesQuery.isError ? (
        <OfficeQueryErrorAlert error={expensesQuery.error} onRetry={() => expensesQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office expenses"
          columns={columns}
          rows={expensesQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={expensesQuery.isPending}
          emptyTitle={`No ${lifecycleStatus} expenses`}
          emptyDescription="Recorded expenses will debit the spender's wallet."
        />
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record Expense"
        footer={
          <div className={styles.modalFooter}>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-expense-form"
              variant="primary"
              loading={createMutation.isPending}
            >
              Save Expense
            </Button>
          </div>
        }
      >
        <form id="create-expense-form" className={styles.formGrid} onSubmit={handleCreate}>
          {createErr.formError ? (
            <Alert variant="danger" title="Save failed" description={createErr.formError} />
          ) : null}
          <Input
            label="Description"
            required
            value={description}
            error={createErr.fieldErrors.description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Customs documentation fee"
          />
          <Input
            label={`Amount (${officeCurrency})`}
            required
            value={amountInput}
            error={amountError ?? createErr.fieldErrors.amountMinor ?? createErr.fieldErrors.currency}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="120.00"
          />
          <Select
            label="Linked File (Optional)"
            value={fileId}
            options={[
              { value: "", label: "None" },
              ...(filesQuery.data?.items ?? []).map((f) => ({
                value: f.id,
                label: `${f.fileCode} — ${f.title}`,
              })),
            ]}
            onChange={(e) => setFileId(e.target.value)}
          />
        </form>
      </Modal>
    </div>
  );
}
