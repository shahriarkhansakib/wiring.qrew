"use client";

import React, { useState } from "react";
import { useFinancePayments, usePaymentMethods } from "@/api";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  EmptyState,
  Input,
  SegmentedPills,
  Select,
  Skeleton,
  Stack,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, PaymentDto, PaymentStatus } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import {
  formatPaymentStatus,
  validateDateRange,
} from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

const PAGE_SIZE = 20;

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
  const [payStatus, setPayStatus] = useState<"all" | PaymentStatus>("all");
  const [payMethodId, setPayMethodId] = useState("");
  const [payCurrency, setPayCurrency] = useState("");
  const [paymentsPage, setPaymentsPage] = useState(1);

  const methodsQuery = usePaymentMethods(tenantId, officeId, { enabled: canRead });
  const payRangeError = validateDateRange(payFrom, payTo);
  const paymentsQuery = useFinancePayments(
    tenantId,
    officeId,
    {
      page: paymentsPage,
      pageSize: PAGE_SIZE,
      ...(payFrom && !payRangeError ? { from: payFrom } : {}),
      ...(payTo && !payRangeError ? { to: payTo } : {}),
      ...(payStatus !== "all" ? { status: payStatus } : {}),
      ...(payMethodId ? { methodId: payMethodId } : {}),
      ...(payCurrency ? { currency: payCurrency as CurrencyCode } : {}),
    },
    { enabled: canRead && !payRangeError }
  );

  const paymentColumns: DataTableColumn<PaymentDto>[] = [
    {
      key: "number",
      header: "MR #",
      render: (row) => <strong className={styles.mono}>{row.number}</strong>,
    },
    {
      key: "paidOn",
      header: "Paid on",
      render: (row) => <span className={styles.mono}>{row.paidOn}</span>,
    },
    {
      key: "methodName",
      header: "Method",
      render: (row) => <span>{row.methodName}</span>,
    },
    {
      key: "reference",
      header: "Reference",
      render: (row) => <span className={styles.detailSub}>{row.reference ?? "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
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
      header: "",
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
                setPaymentsPage(1);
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
                setPaymentsPage(1);
              }}
            />
          </div>
          <div className={styles.selectField}>
            <Select
              label="Method"
              value={payMethodId}
              options={methodOptions}
              onChange={(e) => {
                setPayMethodId(e.target.value);
                setPaymentsPage(1);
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
                  setPaymentsPage(1);
                }}
              />
            </div>
          ) : null}
          <SegmentedPills
            activeId={payStatus}
            onChange={(val) => {
              setPayStatus(val === "recorded" || val === "voided" ? val : "all");
              setPaymentsPage(1);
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
      ) : paymentsQuery.isLoading ? (
        <Skeleton height="220px" />
      ) : paymentsQuery.error ? (
        <OfficeQueryErrorAlert
          error={paymentsQuery.error}
          title="Could not load payments"
          onRetry={() => void paymentsQuery.refetch()}
        />
      ) : !paymentsQuery.data || paymentsQuery.data.items.length === 0 ? (
        <EmptyState
          icon="invoice"
          title="No payments found"
          description="No recorded or voided payments match the selected filters."
        />
      ) : (
        <>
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
          <div className={styles.tableWrap}>
            <DataTable
              columns={paymentColumns}
              rows={paymentsQuery.data.items}
              rowKey={(row) => row.id}
              ariaLabel="Payments list"
            />
          </div>
          {paymentsQuery.data.meta.totalPages > 1 ? (
            <div className={styles.paginationBar}>
              <span>
                Page {paymentsQuery.data.meta.page} of {paymentsQuery.data.meta.totalPages} (
                {paymentsQuery.data.meta.totalItems} payments)
              </span>
              <div className={styles.actionsRow}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={paymentsPage <= 1}
                  onClick={() => setPaymentsPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={paymentsPage >= paymentsQuery.data.meta.totalPages}
                  onClick={() => setPaymentsPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </Stack>
  );
}
