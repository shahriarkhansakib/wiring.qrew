"use client";

import React, { useMemo, useState } from "react";
import { useFinancePayments, useFinanceSummary, usePaymentMethods } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Input,
  SegmentedPills,
  Select,
  Stack,
  useServerTable,
  type DataTableColumn,
  type ServerTableSpec,
} from "@/components/ui";
import type { CurrencyCode, ListPaymentsQuery, PaymentDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert, ServerPaginationBar } from "../office-ui-helpers";
import {
  formatPaymentStatus,
  validateDateRange,
} from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

const PAGE_SIZE = 20;

/**
 * What `GET /finances/payments` sorts and filters by, per column. Amounts of two currencies don't
 * compare, so sorting by amount needs a list in one currency.
 */
export function paymentList(oneCurrency: boolean): ServerTableSpec<ListPaymentsQuery> {
  return {
    sort: { paidOn: "paidOn", ...(oneCurrency ? { amountMinor: "amount" } : {}) },
    defaultSort: { key: "paidOn", direction: "desc" },
    filters: {
      methodName: (methodId) => ({ methodId }),
      status: (status) => ({ status: status as PaymentDto["status"] }),
    },
  };
}

interface FinancesPaymentsTabProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly currencies: readonly string[];
  readonly canRead: boolean;
  readonly canVoid: boolean;
  readonly onVoidPayment: (payment: PaymentDto) => void;
}

export function FinancesPaymentsTab({
  tenantId,
  officeId,
  currencies,
  canRead,
  canVoid,
  onVoidPayment,
}: FinancesPaymentsTabProps) {
  const [payFrom, setPayFrom] = useState("");
  const [payTo, setPayTo] = useState("");
  const [payCurrency, setPayCurrency] = useState("");
  // `currencies` is only the office's until the summary tells which others have money.
  const summaryQuery = useFinanceSummary(tenantId, officeId, { enabled: canRead });
  const oneCurrency = payCurrency !== "" || (summaryQuery.isSuccess && currencies.length <= 1);
  const list = useServerTable(useMemo(() => paymentList(oneCurrency), [oneCurrency]));

  const methodsQuery = usePaymentMethods(tenantId, officeId, { enabled: canRead });
  const payRangeError = validateDateRange(payFrom, payTo);
  const paymentsQuery = useFinancePayments(
    tenantId,
    officeId,
    {
      ...list.query,
      pageSize: PAGE_SIZE,
      ...(payFrom && !payRangeError ? { from: payFrom } : {}),
      ...(payTo && !payRangeError ? { to: payTo } : {}),
      ...(payCurrency ? { currency: payCurrency as CurrencyCode } : {}),
    },
    { enabled: canRead && !payRangeError }
  );

  const paymentColumns: DataTableColumn<PaymentDto>[] = [
    {
      key: "number",
      header: "MR #",
      render: (row, ctx) => <strong className={styles.mono}>{ctx.highlight(row.number)}</strong>,
    },
    {
      key: "paidOn",
      header: "Paid on",
      noWrap: true,
      render: (row) => <span className={styles.mono}>{row.paidOn}</span>,
    },
    {
      key: "methodName",
      header: "Method",
      cellFilter: (row) => ({ value: row.methodId, label: row.methodName }),
      render: (row) => <span>{row.methodName}</span>,
    },
    {
      key: "reference",
      header: "Reference",
      render: (row, ctx) => (
        <span className={styles.detailSub}>{row.reference ? ctx.highlight(row.reference) : "—"}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cellFilter: (row) => ({ value: row.status, label: formatPaymentStatus(row.status).label }),
      render: (row) => {
        const st = formatPaymentStatus(row.status);
        return <Badge variant={st.variant}>{st.label}</Badge>;
      },
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      render: (row) => (
        <span className={styles.amountCell}>
          {formatMoney(row.amountMinor, row.currency)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      hideable: false,
      align: "right",
      render: (row) =>
        canVoid && row.status === "recorded" ? (
          <Button size="sm" variant="ghost" onClick={() => onVoidPayment(row)}>
            Void
          </Button>
        ) : null,
    },
  ];

  const methodOptions = [
    { value: "", label: "All methods" },
    ...(methodsQuery.data?.items ?? []).map((m) => ({
      value: m.id,
      label: m.status === "archived" ? `${m.name} (archived)` : m.name,
    })),
  ];

  return (
    <Stack gap="4">
      <div className={styles.toolbarRow}>
        <div className={styles.filterGroup}>
          <div className={styles.dateField}>
            <Input
              label="From"
              type="date"
              value={payFrom}
              onChange={(e) => {
                setPayFrom(e.target.value);
                list.setPage(1);
              }}
            />
          </div>
          <div className={styles.dateField}>
            <Input
              label="To"
              type="date"
              value={payTo}
              onChange={(e) => {
                setPayTo(e.target.value);
                list.setPage(1);
              }}
            />
          </div>
          <div className={styles.selectField}>
            <Select
              label="Method"
              value={list.filterValue("methodName")}
              options={methodOptions}
              onChange={(e) => {
                const option = methodOptions.find((o) => o.value === e.target.value);
                list.setFilter("methodName", option?.value ? option : null);
              }}
            />
          </div>
          {currencies.length > 1 ? (
            <div className={styles.selectField}>
              <Select
                label="Currency"
                value={payCurrency}
                options={[
                  { value: "", label: "All currencies" },
                  ...currencies.map((code) => ({ value: code, label: code })),
                ]}
                onChange={(e) => {
                  setPayCurrency(e.target.value);
                  list.setPage(1);
                }}
              />
            </div>
          ) : null}
          <SegmentedPills
            activeId={list.filterValue("status") || "all"}
            onChange={(val) => {
              list.setFilter(
                "status",
                val === "recorded" || val === "voided"
                  ? { value: val, label: formatPaymentStatus(val).label }
                  : null
              );
            }}
            options={[
              { id: "all", label: "All" },
              { id: "recorded", label: "Recorded" },
              { id: "voided", label: "Voided" },
            ]}
          />
        </div>
      </div>

      {payRangeError ? (
        <Alert variant="warning" title="Invalid date range" description={payRangeError} />
      ) : (
        <>
          {paymentsQuery.data && paymentsQuery.data.items.length > 0 ? (
            <div className={styles.summaryBanner}>
              <span>Total recorded payments in view</span>
              <Stack gap="1" align="end">
                {paymentsQuery.data.totals.map(({ currency, totalMinor }) => (
                  <span key={currency} className={styles.summaryBannerValue}>
                    {formatMoney(totalMinor, currency)}
                  </span>
                ))}
              </Stack>
            </div>
          ) : null}
          <DataTable
            ariaLabel="Payments list"
            enableToolbar
            server={list.server}
            totalItems={paymentsQuery.data?.meta.totalItems}
            onResetFilters={() => {
              setPayFrom("");
              setPayTo("");
              setPayCurrency("");
            }}
            searchPlaceholder="Search number, reference, note or client"
            columns={paymentColumns}
            rows={paymentsQuery.data?.items ?? []}
            rowKey={(row) => row.id}
            isLoading={paymentsQuery.isPending}
            emptyTitle="No payments found"
            emptyDescription="Recorded payments appear here."
            hasOtherFilters={Boolean(payFrom || payTo || payCurrency)}
            error={
              paymentsQuery.error ? (
                <OfficeQueryErrorAlert
                  error={paymentsQuery.error}
                  title="Could not load payments"
                  onRetry={() => void paymentsQuery.refetch()}
                />
              ) : undefined
            }
          />
          <ServerPaginationBar
            meta={paymentsQuery.data?.meta}
            page={list.page}
            onPageChange={list.setPage}
            itemLabel="payments"
          />
        </>
      )}
    </Stack>
  );
}
