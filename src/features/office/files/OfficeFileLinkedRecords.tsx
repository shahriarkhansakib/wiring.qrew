"use client";

import React from "react";
import {
  isApiError,
  useCommerceOfficeSettings,
  useFinancePayments,
  useOfficeExpenses,
  useOfficeRequisitions,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Section,
  Skeleton,
  Stack,
  type DataTableColumn,
} from "@/components/ui";
import type { ExpenseDto, PaymentDto, RequisitionDto } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral } from "@/lib/money";
import styles from "./OfficeFiles.module.css";
import { formatLinkedRecordCountNote } from "./ops-files-helpers";

interface OfficeFileLinkedRecordsProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly fileId: string;
}

/** A payment keeps its own currency, which may not be the office's. */
export const paymentColumns: DataTableColumn<PaymentDto>[] = [
  { key: "number", header: "Receipt", render: (r) => <span className={styles.mono}>{r.number}</span> },
  { key: "method", header: "Method", render: (r) => r.methodName },
  { key: "paidOn", header: "Date", render: (r) => r.paidOn },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    render: (r) => formatMoney(r.amountMinor, r.currency),
  },
  {
    key: "status",
    header: "Status",
    render: (r) => <Badge variant={r.status === "recorded" ? "success" : "neutral"}>{r.status}</Badge>,
  },
];

export function OfficeFileLinkedRecords({
  tenantId,
  officeId,
  fileId,
}: OfficeFileLinkedRecordsProps) {
  const scope = { type: "office" as const, tenantId, officeId };
  const canExpenses = useCan("office.expense.read", scope).allowed;
  const canRequisitions = useCan("office.requisition.read", scope).allowed;
  const canSeeAllExpenses = useCan("office.expense.read_all", scope).allowed;
  const canReadAllRequisitions = useCan("office.requisition.read_all", scope).allowed;
  const canApprove = useCan("office.requisition.approve", scope).allowed;
  const canReject = useCan("office.requisition.reject", scope).allowed;
  const canDisburse = useCan("office.requisition.disburse", scope).allowed;
  const canSeeAllRequisitions = canReadAllRequisitions || canApprove || canReject || canDisburse;
  const canPayments = useCan("office.finance.ledger.read", scope).allowed;

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const currency = settingsQuery.data?.currency ?? null;

  const expensesQuery = useOfficeExpenses(
    tenantId,
    officeId,
    { fileId, pageSize: 20 },
    { enabled: canExpenses }
  );
  const requisitionsQuery = useOfficeRequisitions(
    tenantId,
    officeId,
    { fileId, pageSize: 20 },
    { enabled: canRequisitions }
  );
  const paymentsQuery = useFinancePayments(
    tenantId,
    officeId,
    { fileId, pageSize: 20 },
    { enabled: canPayments }
  );

  const expenseColumns: DataTableColumn<ExpenseDto>[] = [
    { key: "number", header: "Number", render: (r) => <span className={styles.mono}>{r.number}</span> },
    { key: "category", header: "Category", render: (r) => r.categoryName },
    { key: "description", header: "Description", render: (r) => r.description },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (r) => formatMoneyOrNeutral(r.amountMinor, currency),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <Badge variant={r.status === "recorded" ? "success" : "neutral"}>{r.status}</Badge>,
    },
  ];

  const requisitionColumns: DataTableColumn<RequisitionDto>[] = [
    { key: "number", header: "Number", render: (r) => <span className={styles.mono}>{r.number}</span> },
    { key: "purpose", header: "Purpose", render: (r) => r.purpose },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (r) => formatMoneyOrNeutral(r.approvedAmountMinor ?? r.requestedAmountMinor, currency),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Badge
          variant={
            r.status === "disbursed"
              ? "success"
              : r.status === "rejected"
                ? "danger"
                : "info"
          }
        >
          {r.status}
        </Badge>
      ),
    },
  ];

  const expensesNote = expensesQuery.data
    ? formatLinkedRecordCountNote(
        expensesQuery.data.items.length,
        expensesQuery.data.meta.totalItems,
        "expenses"
      )
    : null;
  const requisitionsNote = requisitionsQuery.data
    ? formatLinkedRecordCountNote(
        requisitionsQuery.data.items.length,
        requisitionsQuery.data.meta.totalItems,
        "requisitions"
      )
    : null;
  const paymentsNote = paymentsQuery.data
    ? formatLinkedRecordCountNote(
        paymentsQuery.data.items.length,
        paymentsQuery.data.meta.totalItems,
        "payments"
      )
    : null;

  return (
    <Stack direction="vertical" gap="4">
      {canExpenses ? (
        <Section
          title="Linked Expenses"
          description={canSeeAllExpenses ? undefined : "Only your own expenses are listed."}
        >
          {expensesQuery.isLoading ? (
            <Skeleton height="80px" />
          ) : expensesQuery.isError ? (
            <Alert
              variant="warning"
              title="Unable to load expenses"
              description={isApiError(expensesQuery.error) ? expensesQuery.error.message : "Error"}
              action={
                <Button size="sm" variant="secondary" onClick={() => void expensesQuery.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : (
            <Stack direction="vertical" gap="2">
              <div className={styles.tableWrap}>
                <DataTable
                  columns={expenseColumns}
                  rows={expensesQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  emptyTitle="No linked expenses"
                  emptyDescription="Expenses recorded against this file will appear here."
                />
              </div>
              {expensesNote ? <p className={styles.historyDate}>{expensesNote}</p> : null}
            </Stack>
          )}
        </Section>
      ) : null}

      {canRequisitions ? (
        <Section
          title="Linked Requisitions"
          description={canSeeAllRequisitions ? undefined : "Only your own requisitions are listed."}
        >
          {requisitionsQuery.isLoading ? (
            <Skeleton height="80px" />
          ) : requisitionsQuery.isError ? (
            <Alert
              variant="warning"
              title="Unable to load requisitions"
              description={
                isApiError(requisitionsQuery.error) ? requisitionsQuery.error.message : "Error"
              }
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void requisitionsQuery.refetch()}
                >
                  Retry
                </Button>
              }
            />
          ) : (
            <Stack direction="vertical" gap="2">
              <div className={styles.tableWrap}>
                <DataTable
                  columns={requisitionColumns}
                  rows={requisitionsQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  emptyTitle="No linked requisitions"
                  emptyDescription="Requisitions requested for this file will appear here."
                />
              </div>
              {requisitionsNote ? <p className={styles.historyDate}>{requisitionsNote}</p> : null}
            </Stack>
          )}
        </Section>
      ) : null}

      {canPayments ? (
        <Section title="Linked Payments">
          {paymentsQuery.isLoading ? (
            <Skeleton height="80px" />
          ) : paymentsQuery.isError ? (
            <Alert
              variant="warning"
              title="Unable to load payments"
              description={isApiError(paymentsQuery.error) ? paymentsQuery.error.message : "Error"}
              action={
                <Button size="sm" variant="secondary" onClick={() => void paymentsQuery.refetch()}>
                  Retry
                </Button>
              }
            />
          ) : (
            <Stack direction="vertical" gap="2">
              <div className={styles.tableWrap}>
                <DataTable
                  columns={paymentColumns}
                  rows={paymentsQuery.data?.items ?? []}
                  rowKey={(r) => r.id}
                  emptyTitle="No linked payments"
                  emptyDescription="Client payments linked to this file will appear here."
                />
              </div>
              {paymentsNote ? <p className={styles.historyDate}>{paymentsNote}</p> : null}
            </Stack>
          )}
        </Section>
      ) : null}
    </Stack>
  );
}
