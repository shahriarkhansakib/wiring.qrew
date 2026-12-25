"use client";

import React, { useMemo, useState } from "react";
import {
  useCommerceCustomers,
  useCommerceOfficeSettings,
  useCreateOfficeExpense,
  useExpenseCategories,
  useOfficeExpenses,
  useQrewOfficeFiles,
  useVoidOfficeExpense,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  SegmentedPills,
  type DataTableColumn,
} from "@/components/ui";
import type { CreateExpenseRequest, CurrencyCode, ExpenseDto } from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { formatDhakaDate } from "@/lib/summary-format";
import { useSubmitOnce } from "@/lib/use-submit-once";
import {
  OfficeQueryErrorAlert,
  ServerPaginationBar,
  extractApiErrors,
  resolveSelectedFileOption,
  type SelectedFileOption,
} from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { ExpenseReceiptsModal } from "./ExpenseReceiptsModal";
import { buildExpenseColumns } from "./office-expense-columns";
import { CreateExpenseModal, VoidExpenseModal } from "./OfficeExpenseModals";

const PAGE_SIZE = 25;

type ExpenseStatusFilter = "all" | "recorded" | "voided";

function todayCalendarDate(): string {
  return formatDhakaDate(new Date().toISOString());
}

export function OfficeExpensesView({
  tenantId,
  officeId,
}: {
  tenantId: string;
  officeId: string;
}) {
  const terms = useTerms();
  const scope = useMemo(() => ({ type: "office" as const, tenantId, officeId }), [tenantId, officeId]);

  const canRead = useCan("office.expense.read", scope).allowed;
  const canSeeEveryone = useCan("office.expense.read_all", scope).allowed;
  const canCreate = useCan("office.expense.create", scope).allowed;
  const canVoid = useCan("office.expense.void", scope).allowed;
  const canReadCategories = useCan("office.expense_category.read", scope).allowed;
  const canReadFiles = useCan("office.ops.file.read", scope).allowed;
  const canReadClients = useCan("office.client.read", scope).allowed;
  const canReadReceipts = useCan("office.expense.receipt.read", scope).allowed;
  const canUploadReceipts = useCan("office.expense.receipt.upload", scope).allowed;
  const canDeleteReceipts = useCan("office.expense.receipt.delete", scope).allowed;

  const todayIso = todayCalendarDate();
  const [statusFilter, setStatusFilter] = useState<ExpenseStatusFilter>("all");
  const [page, setPage] = useState(1);
  const [fileSearch, setFileSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<ExpenseDto | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [receiptsTarget, setReceiptsTarget] = useState<{
    expense: ExpenseDto;
    justRecorded: boolean;
  } | null>(null);

  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [spentOn, setSpentOn] = useState(todayIso);
  const [selectedFile, setSelectedFile] = useState<SelectedFileOption | null>(null);
  const [clientId, setClientId] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [spentOnError, setSpentOnError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const submitOnce = useSubmitOnce(createOpen);

  const expensesQuery = useOfficeExpenses(
    tenantId,
    officeId,
    {
      page,
      pageSize: PAGE_SIZE,
      ...(statusFilter === "all" ? {} : { status: statusFilter }),
    },
    { enabled: canRead }
  );
  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const categoriesQuery = useExpenseCategories(tenantId, officeId, {
    enabled: canReadCategories,
  });
  const filesQuery = useQrewOfficeFiles(
    tenantId,
    officeId,
    {
      pageSize: 100,
      ...(fileSearch.trim() ? { search: fileSearch.trim() } : {}),
    },
    { enabled: canReadFiles }
  );
  const customersQuery = useCommerceCustomers(
    canReadClients ? tenantId : "",
    canReadClients ? officeId : "",
    { pageSize: 100 }
  );
  const createMutation = useCreateOfficeExpense(tenantId, officeId);
  const voidMutation = useVoidOfficeExpense(tenantId, officeId);

  const officeCurrency = settingsQuery.data?.currency as CurrencyCode | undefined;
  const currencyReady = Boolean(officeCurrency) && !settingsQuery.isError;

  const fileLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of filesQuery.data?.items ?? []) {
      map.set(f.id.toLowerCase(), `${f.displayNumber} — ${f.title}`);
    }
    return map;
  }, [filesQuery.data]);

  const clientNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customersQuery.data?.items ?? []) {
      map.set(c.id.toLowerCase(), c.name);
    }
    return map;
  }, [customersQuery.data]);

  const handleFileIdChange = (nextId: string) =>
    setSelectedFile((prev) => resolveSelectedFileOption(nextId, filesQuery.data?.items ?? [], prev));

  const handleCloseCreate = () => {
    if (createMutation.isPending) return;
    setCreateOpen(false);
    setFileSearch("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    setAmountError(null);
    setSpentOnError(null);
    if (!currencyReady || !officeCurrency) return;

    const parsed = parseMajorInput(amountInput, officeCurrency, { noun: "amount" });
    if (!parsed.ok) {
      setAmountError(parsed.message);
      return;
    }
    if (parsed.minor <= 0) {
      setAmountError("Amount must be greater than 0");
      return;
    }
    if (spentOn > todayCalendarDate()) {
      setSpentOnError("Spent-on date cannot be in the future.");
      return;
    }

    const body: CreateExpenseRequest = {
      categoryId,
      amountMinor: parsed.minor,
      description: description.trim(),
      spentOn,
      ...(selectedFile?.id ? { fileId: selectedFile.id } : {}),
      ...(clientId ? { clientId } : {}),
    };
    try {
      const created = await submitOnce(body, (idempotencyKey) =>
        createMutation.mutateAsync({ idempotencyKey, body })
      );
      if (!created) return;
      setCategoryId("");
      setDescription("");
      setAmountInput("");
      setSpentOn(todayCalendarDate());
      setSelectedFile(null);
      setFileSearch("");
      setClientId("");
      setCreateOpen(false);
      if (canUploadReceipts) setReceiptsTarget({ expense: created, justRecorded: true });
    } catch {
      // surfaced via createMutation.error
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidTarget) return;
    setActionError(null);
    try {
      await voidMutation.mutateAsync({
        expenseId: voidTarget.id,
        body: { reason: voidReason.trim() },
      });
      setVoidTarget(null);
      setVoidReason("");
    } catch (err) {
      setActionError(extractApiErrors(err).formError ?? "Unable to void expense.");
    }
  };

  const columns: DataTableColumn<ExpenseDto>[] = buildExpenseColumns({
    officeCurrency,
    fileLabelById,
    clientNameById,
    canVoid,
    isVoidPending: voidMutation.isPending,
    onVoid: (row) => {
      setVoidTarget(row);
      setVoidReason("");
    },
    canReadReceipts,
    onReceipts:
      canReadReceipts || canUploadReceipts
        ? (row) => setReceiptsTarget({ expense: row, justRecorded: false })
        : undefined,
  });

  // The listed row is newer than the one clicked: the expense may have been voided since.
  const receiptsExpense =
    expensesQuery.data?.items.find((e) => e.id === receiptsTarget?.expense.id) ??
    receiptsTarget?.expense;

  if (!canRead) {
    return (
      <div className={styles.page}>
        <Alert
          variant="danger"
          title="Access restricted"
          description={`You do not have permission to view ${terms.office} expenses.`}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>{canSeeEveryone ? "Expenses" : "My Expenses"}</h1>
            {officeCurrency ? <Badge variant="mono">{officeCurrency}</Badge> : null}
          </div>
          <p className={styles.subtitle}>
            {canSeeEveryone
              ? "Record categorized expenses and debit staff wallets automatically."
              : "What you paid from your wallet."}
          </p>
        </div>
        {canCreate ? (
          <Button variant="primary" disabled={!currencyReady} onClick={() => setCreateOpen(true)}>
            Record Expense
          </Button>
        ) : null}
      </div>

      {settingsQuery.isError ? (
        <Alert
          variant="info"
          title="Currency settings unavailable"
          description={`Configure commerce settings for this ${terms.office} before recording monetary amounts.`}
        />
      ) : null}

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={statusFilter}
          onChange={(v) => {
            setStatusFilter(v as ExpenseStatusFilter);
            setPage(1);
          }}
          options={[
            { id: "all", label: "All" },
            { id: "recorded", label: "Recorded" },
            { id: "voided", label: "Voided" },
          ]}
        />
      </div>

      {actionError ? <Alert variant="danger" title="Action failed" description={actionError} /> : null}

      {expensesQuery.isError ? (
        <OfficeQueryErrorAlert error={expensesQuery.error} onRetry={() => expensesQuery.refetch()} />
      ) : (
        <>
          <DataTable
            ariaLabel={`${terms.Office} expenses`}
            enableToolbar
            pageOnly={(expensesQuery.data?.meta.totalPages ?? 1) > 1}
            searchPlaceholder={(expensesQuery.data?.meta.totalPages ?? 1) > 1 ? "Search this page..." : "Search..."}
            columns={columns}
            rows={expensesQuery.data?.items ?? []}
            rowKey={(row) => row.id}
            isLoading={expensesQuery.isPending}
            emptyTitle="No expenses"
            emptyDescription={
              canSeeEveryone
                ? "Recorded expenses will debit the spender's wallet."
                : "Record an expense to pay it from your wallet."
            }
          />
          <ServerPaginationBar
            meta={expensesQuery.data?.meta}
            page={page}
            onPageChange={setPage}
            itemLabel="expenses"
          />
        </>
      )}

      {canCreate ? (
        <CreateExpenseModal
          open={createOpen}
          onClose={handleCloseCreate}
          onSubmit={handleCreate}
          officeCurrency={officeCurrency}
          currencyReady={currencyReady}
          categoryId={categoryId}
          onCategoryIdChange={setCategoryId}
          categories={categoriesQuery.data?.items ?? []}
          description={description}
          onDescriptionChange={setDescription}
          amountInput={amountInput}
          onAmountInputChange={setAmountInput}
          spentOn={spentOn}
          onSpentOnChange={setSpentOn}
          todayIso={todayIso}
          selectedFile={selectedFile}
          onFileIdChange={handleFileIdChange}
          files={filesQuery.data?.items ?? []}
          canReadFiles={canReadFiles}
          fileSearch={fileSearch}
          onFileSearchChange={setFileSearch}
          clientId={clientId}
          onClientIdChange={setClientId}
          clients={customersQuery.data?.items ?? []}
          canReadClients={canReadClients}
          amountError={amountError}
          spentOnError={spentOnError}
          createError={createMutation.error}
          isPending={createMutation.isPending}
        />
      ) : null}

      {receiptsTarget && receiptsExpense ? (
        <ExpenseReceiptsModal
          key={receiptsExpense.id}
          tenantId={tenantId}
          officeId={officeId}
          expense={receiptsExpense}
          justRecorded={receiptsTarget.justRecorded}
          canRead={canReadReceipts}
          canUpload={canUploadReceipts}
          canDelete={canDeleteReceipts}
          onClose={() => setReceiptsTarget(null)}
        />
      ) : null}

      <VoidExpenseModal
        target={voidTarget}
        officeCurrency={officeCurrency}
        reason={voidReason}
        onReasonChange={setVoidReason}
        voidError={voidMutation.error}
        onClose={() => setVoidTarget(null)}
        onConfirm={() => void handleConfirmVoid()}
        isPending={voidMutation.isPending}
      />
    </div>
  );
}
