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
import type { CurrencyCode, ExpenseDto } from "@/contracts";
import { formatMoney, parseMajorInput } from "@/lib/money";
import { useTerms } from "@/lib/terms";
import { OfficeQueryErrorAlert, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { CreateExpenseModal, VoidExpenseModal } from "./OfficeExpenseModals";

type ExpenseStatusFilter = "all" | "recorded" | "voided";

function todayCalendarDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function shortId(id: string | null): string {
  return id ? id.slice(0, 8) : "—";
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
  const canCreate = useCan("office.expense.create", scope).allowed;
  const canVoid = useCan("office.expense.void", scope).allowed;
  const canReadCategories = useCan("office.expense_category.read", scope).allowed;
  const canReadFiles = useCan("office.ops.file.read", scope).allowed;
  const canReadClients = useCan("office.client.read", scope).allowed;

  const todayIso = todayCalendarDate();
  const [statusFilter, setStatusFilter] = useState<ExpenseStatusFilter>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<ExpenseDto | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [spentOn, setSpentOn] = useState(todayIso);
  const [fileId, setFileId] = useState("");
  const [clientId, setClientId] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [spentOnError, setSpentOnError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const expensesQuery = useOfficeExpenses(
    tenantId,
    officeId,
    statusFilter === "all" ? {} : { status: statusFilter },
    { enabled: canRead }
  );
  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const categoriesQuery = useExpenseCategories(tenantId, officeId, {
    enabled: canReadCategories,
  });
  const filesQuery = useQrewOfficeFiles(tenantId, officeId, {}, { enabled: canReadFiles });
  const customersQuery = useCommerceCustomers(
    canReadClients ? tenantId : "",
    canReadClients ? officeId : "",
    { pageSize: 100 }
  );
  const createMutation = useCreateOfficeExpense(tenantId, officeId);
  const voidMutation = useVoidOfficeExpense(tenantId, officeId);

  const officeCurrency: CurrencyCode = (settingsQuery.data?.currency as CurrencyCode) ?? "USD";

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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setAmountError(null);
    setSpentOnError(null);

    const parsed = parseMajorInput(amountInput, officeCurrency);
    if (!parsed.ok || parsed.minor <= 0) {
      setAmountError("Enter a valid positive amount.");
      return;
    }
    if (spentOn > todayCalendarDate()) {
      setSpentOnError("Spent-on date cannot be in the future.");
      return;
    }

    try {
      await createMutation.mutateAsync({
        categoryId,
        amountMinor: parsed.minor,
        description: description.trim(),
        spentOn,
        ...(fileId ? { fileId } : {}),
        ...(clientId ? { clientId } : {}),
      });
      setCategoryId("");
      setDescription("");
      setAmountInput("");
      setSpentOn(todayCalendarDate());
      setFileId("");
      setClientId("");
      setCreateOpen(false);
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

  const columns: DataTableColumn<ExpenseDto>[] = [
    {
      key: "number",
      header: "Number",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.number,
      sortValue: (row) => row.number,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.number)}</span>,
    },
    {
      key: "categoryName",
      header: "Category",
      sortable: true,
      filterable: true,
      filterValue: (row) => `${row.categoryName} EXP_${row.categoryToken}`,
      sortValue: (row) => row.categoryName,
      render: (row, ctx) => (
        <div className={styles.actionsRow}>
          <span>{ctx.highlight(row.categoryName)}</span>
          <Badge variant="mono">{`EXP_${row.categoryToken}`}</Badge>
        </div>
      ),
    },
    {
      key: "spentOn",
      header: "Spent On",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.spentOn,
      sortValue: (row) => row.spentOn,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.spentOn)}</span>,
    },
    {
      key: "description",
      header: "Description",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.description,
      sortValue: (row) => row.description,
      render: (row, ctx) => (
        <div>
          <div>{ctx.highlight(row.description)}</div>
          {row.status === "voided" && row.voidReason ? (
            <div className={styles.muted}>Voided: &ldquo;{row.voidReason}&rdquo;</div>
          ) : null}
        </div>
      ),
    },
    {
      key: "fileId",
      header: "File / Client",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        [
          row.fileId ? (fileLabelById.get(row.fileId.toLowerCase()) ?? row.fileId) : "",
          row.clientId ? (clientNameById.get(row.clientId.toLowerCase()) ?? row.clientId) : "",
        ].join(" "),
      sortValue: (row) => row.fileId ?? row.clientId ?? "",
      render: (row, ctx) => {
        const fileText = row.fileId
          ? (fileLabelById.get(row.fileId.toLowerCase()) ?? shortId(row.fileId))
          : null;
        const clientText = row.clientId
          ? (clientNameById.get(row.clientId.toLowerCase()) ?? shortId(row.clientId))
          : null;
        if (!fileText && !clientText) return "—";
        return (
          <div>
            {fileText ? <div>{ctx.highlight(fileText)}</div> : null}
            {clientText ? <div className={styles.muted}>{ctx.highlight(clientText)}</div> : null}
          </div>
        );
      },
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.amountMinor, officeCurrency),
      sortValue: (row) => row.amountMinor,
      render: (row, ctx) => ctx.highlight(formatMoney(row.amountMinor, officeCurrency)),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.status,
      sortValue: (row) => row.status,
      render: (row) => (
        <Badge variant={row.status === "recorded" ? "success" : "neutral"}>{row.status}</Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) =>
        row.status === "recorded" && canVoid ? (
          <Button
            size="sm"
            variant="danger-soft"
            disabled={voidMutation.isPending}
            onClick={() => {
              setVoidTarget(row);
              setVoidReason("");
            }}
          >
            Void
          </Button>
        ) : row.status === "voided" ? (
          <span className={styles.muted}>Reversed</span>
        ) : null,
    },
  ];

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
            <h1 className={styles.title}>Expenses</h1>
            <Badge variant="mono">{officeCurrency}</Badge>
          </div>
          <p className={styles.subtitle}>
            Record categorized expenses and debit staff wallets automatically.
          </p>
        </div>
        {canCreate ? (
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            Record Expense
          </Button>
        ) : null}
      </div>

      <div className={styles.toolbar}>
        <SegmentedPills
          activeId={statusFilter}
          onChange={(v) => setStatusFilter(v as ExpenseStatusFilter)}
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
        <DataTable
          ariaLabel={`${terms.Office} expenses`}
          enableToolbar
          searchPlaceholder="Search expenses..."
          columns={columns}
          rows={expensesQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={expensesQuery.isPending}
          emptyTitle="No expenses"
          emptyDescription="Recorded expenses will debit the spender's wallet."
        />
      )}

      {canCreate ? (
        <CreateExpenseModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreate}
          officeCurrency={officeCurrency}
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
          fileId={fileId}
          onFileIdChange={setFileId}
          files={filesQuery.data?.items ?? []}
          canReadFiles={canReadFiles}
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
