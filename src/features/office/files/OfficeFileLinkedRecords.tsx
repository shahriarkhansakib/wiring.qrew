"use client";

import React from "react";
import {
  isApiError,
  useCommerceOfficeSettings,
  useOpsFileExpenses,
  useOpsFilePayments,
  useOpsFileRequisitions,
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
import type { PaymentDto } from "@/contracts";
import type { ExpenseDto, RequisitionDto } from "@/contracts/qrew1/wallets";
import { formatMoney } from "@/lib/money";
import styles from "./OfficeFiles.module.css";

interface OfficeFileLinkedRecordsProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly fileId: string;
}

export function OfficeFileLinkedRecords({
  tenantId,
  officeId,
  fileId,
}: OfficeFileLinkedRecordsProps) {
  const scope = { type: "office" as const, tenantId, officeId };
  const canExpenses = useCan("office.expense.read", scope).allowed;
  const canRequisitions = useCan("office.requisition.read", scope).allowed;
  const canPayments = useCan("office.finance.ledger.read", scope).allowed;

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const currency = settingsQuery.data?.currency ?? "USD";

  const expensesQuery = useOpsFileExpenses(
    tenantId,
    officeId,
    { fileId, pageSize: 20 },
    { enabled: canExpenses }
  );
  const requisitionsQuery = useOpsFileRequisitions(
    tenantId,
    officeId,
    { fileId, pageSize: 20 },
    { enabled: canRequisitions }
  );
  const paymentsQuery = useOpsFilePayments(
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
      render: (r) => formatMoney(r.amountMinor, currency),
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
      render: (r) => formatMoney(r.approvedAmountMinor ?? r.requestedAmountMinor, currency),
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

  const paymentColumns: DataTableColumn<PaymentDto>[] = [
    { key: "number", header: "Receipt", render: (r) => <span className={styles.mono}>{r.number}</span> },
    { key: "method", header: "Method", render: (r) => r.methodName },
    { key: "paidOn", header: "Date", render: (r) => r.paidOn },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (r) => formatMoney(r.amountMinor, currency),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => <Badge variant={r.status === "recorded" ? "success" : "neutral"}>{r.status}</Badge>,
    },
  ];

  return (
    <Stack direction="vertical" gap="4">
      {canExpenses ? (
        <Section title="Linked Expenses">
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
            <div className={styles.tableWrap}>
              <DataTable
                columns={expenseColumns}
                rows={expensesQuery.data?.items ?? []}
                rowKey={(r) => r.id}
                emptyTitle="No linked expenses"
                emptyDescription="Expenses recorded against this file will appear here."
              />
            </div>
          )}
        </Section>
      ) : null}

      {canRequisitions ? (
        <Section title="Linked Requisitions">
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
            <div className={styles.tableWrap}>
              <DataTable
                columns={requisitionColumns}
                rows={requisitionsQuery.data?.items ?? []}
                rowKey={(r) => r.id}
                emptyTitle="No linked requisitions"
                emptyDescription="Requisitions requested for this file will appear here."
              />
            </div>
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
            <div className={styles.tableWrap}>
              <DataTable
                columns={paymentColumns}
                rows={paymentsQuery.data?.items ?? []}
                rowKey={(r) => r.id}
                emptyTitle="No linked payments"
                emptyDescription="Client payments linked to this file will appear here."
              />
            </div>
          )}
        </Section>
      ) : null}
    </Stack>
  );
}
