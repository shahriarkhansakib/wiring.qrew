"use client";

import React, { useState } from "react";
import {
  useArchiveOfficeExpense,
  useCommerceOfficeSettings,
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
import {
  MoneyActionConfirmDialog,
  OfficeQueryErrorAlert,
  extractApiErrors,
  type MoneyConfirmState,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { useTerms } from "@/lib/terms";

export function OfficeExpensesView({
  officeId,
  tenantId,
  initialLifecycleStatus = "active",
}: {
  officeId: string;
  tenantId?: string;
  initialLifecycleStatus?: OfficeRecordLifecycleStatus;
}) {
  const terms = useTerms();
  const [lifecycleStatus, setLifecycleStatus] =
    useState<OfficeRecordLifecycleStatus>(initialLifecycleStatus);
  const [createOpen, setCreateOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<OfficeExpenseDto | null>(null);
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [fileId, setFileId] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingExpenseId, setPendingExpenseId] = useState<string | null>(null);

  const expensesQuery = useOfficeExpenses(officeId, { lifecycleStatus });
  const commerceSettingsQuery = useCommerceOfficeSettings(tenantId ?? "", tenantId ? officeId : "");
  const legacySettingsQuery = useOfficeSettings(tenantId ? "" : officeId);
  const settingsQuery = tenantId ? commerceSettingsQuery : legacySettingsQuery;
  const filesQuery = useOfficeFiles(officeId, { lifecycleStatus: "active" });
  const createMutation = useCreateOfficeExpense(officeId);
  const archiveMutation = useArchiveOfficeExpense(officeId);

  const officeCurrency: CurrencyCode | undefined = settingsQuery.data?.currency;
  const currencyReady = Boolean(officeCurrency) && !settingsQuery.isError;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officeCurrency) return;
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

  const handleConfirmArchiveToggle = async () => {
    if (!confirmTarget) return;
    setActionError(null);
    setPendingExpenseId(confirmTarget.id);
    try {
      await archiveMutation.mutateAsync({
        expenseId: confirmTarget.id,
        body: { archived: confirmTarget.lifecycleStatus !== "archived" },
      });
      setConfirmTarget(null);
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to update expense.");
    } finally {
      setPendingExpenseId(null);
    }
  };

  const columns: DataTableColumn<OfficeExpenseDto>[] = [
    {
      key: "recordNo",
      header: "Record #",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.recordNo,
      sortValue: (row) => row.recordNo,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.recordNo)}</span>,
    },
    {
      key: "spentByName",
      header: "Spent By",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.spentByName,
      sortValue: (row) => row.spentByName,
      render: (row, ctx) => ctx.highlight(row.spentByName),
    },
    {
      key: "fileLabel",
      header: "File",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.fileLabel ?? "",
      sortValue: (row) => row.fileLabel ?? "",
      render: (row, ctx) => (row.fileLabel ? ctx.highlight(row.fileLabel) : "—"),
    },
    {
      key: "description",
      header: "Description",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.description,
      sortValue: (row) => row.description,
      render: (row, ctx) => ctx.highlight(row.description),
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.amountMinor, row.currency),
      sortValue: (row) => row.amountMinor,
      render: (row, ctx) => ctx.highlight(formatMoney(row.amountMinor, row.currency)),
    },
    {
      key: "lifecycleStatus",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.lifecycleStatus,
      sortValue: (row) => row.lifecycleStatus,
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
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.lifecycleStatus === "archived" ? (
            <span className={styles.muted}>Reversed</span>
          ) : null}
          <Button
            size="sm"
            variant={row.lifecycleStatus === "archived" ? "secondary" : "danger-soft"}
            loading={pendingExpenseId === row.id}
            disabled={pendingExpenseId !== null}
            onClick={() => setConfirmTarget(row)}
          >
            {row.lifecycleStatus === "archived" ? "Unarchive" : "Void / Archive"}
          </Button>
        </div>
      ),
    },
  ];

  const createErr = extractApiErrors(createMutation.error);
  const confirmState: MoneyConfirmState | null = confirmTarget
    ? confirmTarget.lifecycleStatus === "archived"
      ? {
          title: `Restore ${confirmTarget.recordNo}`,
          description: `Restore expense ${confirmTarget.recordNo} (${formatMoney(confirmTarget.amountMinor, confirmTarget.currency)}) for ${confirmTarget.spentByName}? This will debit ${formatMoney(confirmTarget.amountMinor, confirmTarget.currency)} from their wallet.`,
          confirmLabel: "Confirm Restore",
          variant: "default",
        }
      : {
          title: `Void ${confirmTarget.recordNo}`,
          description: `Void expense ${confirmTarget.recordNo} (${formatMoney(confirmTarget.amountMinor, confirmTarget.currency)}) for ${confirmTarget.spentByName}? This will credit ${formatMoney(confirmTarget.amountMinor, confirmTarget.currency)} back to their wallet.`,
          confirmLabel: "Confirm Void",
          variant: "danger",
        }
    : null;

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Expenses</h1>
            {officeCurrency ? <Badge variant="mono">{officeCurrency}</Badge> : null}
          </div>
          <p className={styles.subtitle}>
            Record expenses against files and debit staff wallets automatically.
          </p>
        </div>
        <Button variant="primary" disabled={!currencyReady} onClick={() => setCreateOpen(true)}>
          Record Expense
        </Button>
      </div>

      {settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : null}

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

      {settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : expensesQuery.isError ? (
        <OfficeQueryErrorAlert error={expensesQuery.error} onRetry={() => expensesQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} expenses`}
          enableToolbar
          searchPlaceholder="Search expenses..."
          columns={columns}
          rows={expensesQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={expensesQuery.isPending || settingsQuery.isPending}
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
              disabled={!currencyReady}
              loading={createMutation.isPending}
            >
              Save Expense
            </Button>
          </div>
        }
      >
        <form id="create-expense-form" className={styles.formGrid} onSubmit={handleCreate}>
          {settingsQuery.isError ? (
            <OfficeQueryErrorAlert
              title={`Failed to load ${terms.office} settings`}
              error={settingsQuery.error}
              onRetry={() => settingsQuery.refetch()}
            />
          ) : null}
          {createErr.formError ? (
            <Alert variant="danger" title="Save failed" description={createErr.formError} />
          ) : null}
          <Input
            label="Description"
            required
            disabled={!currencyReady}
            value={description}
            error={createErr.fieldErrors.description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Customs documentation fee"
          />
          <Input
            label={`Amount (${officeCurrency ?? "Loading..."})`}
            required
            disabled={!currencyReady}
            value={amountInput}
            error={amountError ?? createErr.fieldErrors.amountMinor ?? createErr.fieldErrors.currency}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder="120.00"
          />
          <Select
            label="Linked File (Optional)"
            disabled={!currencyReady}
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

      <MoneyActionConfirmDialog
        state={confirmState}
        loading={pendingExpenseId !== null}
        onClose={() => setConfirmTarget(null)}
        onConfirm={() => void handleConfirmArchiveToggle()}
      />
    </div>
  );
}
