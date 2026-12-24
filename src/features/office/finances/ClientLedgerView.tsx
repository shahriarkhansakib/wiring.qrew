"use client";

import React, { useMemo, useState } from "react";
import { useClientLedger, useFinancePayments } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert,
  Badge,
  Button,
  DataTable,
  EmptyState,
  Grid,
  Input,
  PageHeader,
  QrewIcon,
  Skeleton,
  Stack,
  StatCard,
  type DataTableColumn,
} from "@/components/ui";
import type { CurrencyCode, LedgerEntryDto, PaymentDto } from "@/contracts";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import { AdjustLedgerModal } from "./AdjustLedgerModal";
import {
  formatAmountInOfficeCurrency,
  formatLedgerKind,
  formatSignedBalance,
  formatSignedEntryAmount,
  validateDateRange,
} from "./finances-helpers";
import { LedgerCurrencySelect } from "./LedgerCurrencySelect";
import styles from "./OfficeFinancesView.module.css";
import { RecordPaymentModal } from "./RecordPaymentModal";
import { VoidPaymentModal } from "./VoidPaymentModal";

const PAGE_SIZE = 25;

interface ClientLedgerViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly clientId: string;
  readonly clientName: string;
  readonly officeCurrency: string;
  /** Every currency in use in the office. */
  readonly currencies: readonly string[];
  readonly initialCurrency: string | null;
  readonly onBack: () => void;
}

export function ClientLedgerView({
  tenantId,
  officeId,
  clientId,
  clientName,
  officeCurrency,
  currencies,
  initialCurrency,
  onBack,
}: ClientLedgerViewProps) {
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );
  const canRecord = useCan("office.finance.ledger.record_payment", scope).allowed;
  const canVoid = useCan("office.finance.ledger.void_payment", scope).allowed;
  const canAdjust = useCan("office.finance.ledger.adjust", scope).allowed;

  const [currencyCode, setCurrencyCode] = useState(initialCurrency ?? officeCurrency);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [recordOpen, setRecordOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<PaymentDto | null>(null);

  const rangeError = validateDateRange(from, to);

  const ledgerQuery = useClientLedger(
    tenantId,
    officeId,
    clientId,
    {
      page,
      pageSize: PAGE_SIZE,
      currency: currencyCode as CurrencyCode,
      ...(from && !rangeError ? { from } : {}),
      ...(to && !rangeError ? { to } : {}),
    },
    { enabled: !rangeError }
  );

  const paymentsQuery = useFinancePayments(tenantId, officeId, {
    clientId,
    page: 1,
    pageSize: 100,
  });

  const paymentsById = useMemo(() => {
    const map = new Map<string, PaymentDto>();
    for (const p of paymentsQuery.data?.items ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [paymentsQuery.data]);

  const columns: DataTableColumn<LedgerEntryDto>[] = [
    {
      key: "occurredOn",
      header: "Date",
      render: (row) => <span className={styles.mono}>{row.occurredOn}</span>,
    },
    {
      key: "kind",
      header: "Type",
      render: (row) => {
        const meta = formatLedgerKind(row.kind);
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      key: "details",
      header: "Details",
      render: (row) => {
        const payment = row.paymentId ? paymentsById.get(row.paymentId) : undefined;
        return (
          <div className={styles.detailMeta}>
            {payment ? (
              <span>
                <strong className={styles.mono}>{payment.number}</strong> · {payment.methodName}
                {payment.reference ? ` · Ref ${payment.reference}` : ""}
              </span>
            ) : row.sourceType ? (
              <span>{row.sourceType}</span>
            ) : null}
            {row.reason ? <span className={styles.detailSub}>{row.reason}</span> : null}
            {payment?.status === "voided" && row.kind === "payment" ? (
              <span className={styles.detailSub}>
                Voided{payment.voidReason ? `: ${payment.voidReason}` : ""}
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      render: (row) => (
        <span className={styles.amountCell}>
          {formatSignedEntryAmount(row.amountMinor, currencyCode)}
        </span>
      ),
    },
    {
      key: "balanceAfterMinor",
      header: "Running balance",
      align: "right",
      render: (row) => {
        const bal = formatSignedBalance(row.balanceAfterMinor, currencyCode);
        return (
          <div className={styles.balanceWrap}>
            <span className={styles.amountCell}>{bal.display}</span>
            {bal.tone === "credit" ? <Badge variant="success">Credit</Badge> : null}
          </div>
        );
      },
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (row) => {
        if (!canVoid || row.kind !== "payment" || !row.paymentId) return null;
        const payment = paymentsById.get(row.paymentId);
        if (!payment || payment.status === "voided") return null;
        return (
          <Button size="sm" variant="ghost" onClick={() => setVoidTarget(payment)}>
            Void
          </Button>
        );
      },
    },
  ];

  const statement = ledgerQuery.data;
  const currentBal = statement ? formatSignedBalance(statement.balanceMinor, currencyCode) : null;
  const openingBal = statement
    ? formatSignedBalance(statement.openingBalanceMinor, currencyCode)
    : null;
  const closingBal = statement
    ? formatSignedBalance(statement.closingBalanceMinor, currencyCode)
    : null;

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={`${clientName} — Ledger`}
        description="Statement of charges, payments, reversals, and manual adjustments."
        actions={
          <div className={styles.ledgerHeaderActions}>
            <Button size="sm" variant="secondary" onClick={onBack}>
              <QrewIcon name="chevronLeft" size={14} />
              Back to balances
            </Button>
            {canAdjust ? (
              <Button size="sm" variant="secondary" onClick={() => setAdjustOpen(true)}>
                Manual adjustment
              </Button>
            ) : null}
            {canRecord ? (
              <Button size="sm" variant="primary" onClick={() => setRecordOpen(true)}>
                Record payment
              </Button>
            ) : null}
          </div>
        }
      />

      {ledgerQuery.isLoading ? (
        <Stack gap="4" role="status" aria-busy="true">
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            <Skeleton height="96px" />
            <Skeleton height="96px" />
            <Skeleton height="96px" />
            <Skeleton height="96px" />
          </Grid>
          <Skeleton height="240px" />
        </Stack>
      ) : ledgerQuery.error ? (
        <OfficeQueryErrorAlert
          error={ledgerQuery.error}
          title="Could not load client ledger"
          onRetry={() => void ledgerQuery.refetch()}
        />
      ) : statement && currentBal && openingBal && closingBal ? (
        <>
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            <StatCard
              label="Current balance"
              value={currentBal.display}
              delta={currentBal.badgeLabel}
              deltaTone={
                currentBal.tone === "credit"
                  ? "positive"
                  : currentBal.tone === "owed"
                    ? "negative"
                    : "neutral"
              }
            />
            <StatCard
              label="Available credit"
              value={formatAmountInOfficeCurrency(statement.availableCreditMinor, currencyCode)}
              hint="Credit held below zero"
            />
            <StatCard
              label="Balance brought forward"
              value={openingBal.display}
              hint={from ? `Before ${from}` : "Opening balance"}
            />
            <StatCard
              label="Closing balance"
              value={closingBal.display}
              hint={to ? `Up to ${to}` : "End of statement"}
            />
          </Grid>

          <div className={styles.toolbarRow}>
            <div className={styles.filterGroup}>
              <LedgerCurrencySelect
                balances={statement.balances}
                value={currencyCode}
                onChange={(next) => {
                  setCurrencyCode(next);
                  setPage(1);
                }}
              />
              <div className={styles.dateField}>
                <Input
                  label="From"
                  type="date"
                  value={from}
                  onChange={(e) => {
                    setFrom(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div className={styles.dateField}>
                <Input
                  label="To"
                  type="date"
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              {from || to ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFrom("");
                    setTo("");
                    setPage(1);
                  }}
                >
                  Clear dates
                </Button>
              ) : null}
            </div>
          </div>

          {rangeError ? (
            <Alert variant="warning" title="Invalid date range" description={rangeError} />
          ) : statement.items.length === 0 ? (
            <EmptyState
              icon="invoice"
              title="No ledger entries in range"
              description={
                from || to
                  ? "No entries match the selected date range."
                  : "This client has no ledger entries yet."
              }
            />
          ) : (
            <div className={styles.tableWrap}>
              <DataTable
                columns={columns}
                rows={statement.items}
                rowKey={(row) => row.id}
                ariaLabel={`${clientName} ledger statement`}
              />
            </div>
          )}

          {statement.meta.totalPages > 1 ? (
            <div className={styles.paginationBar}>
              <span>
                Page {statement.meta.page} of {statement.meta.totalPages} ({statement.meta.totalItems} entries)
              </span>
              <div className={styles.actionsRow}>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={page >= statement.meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      <RecordPaymentModal
        open={recordOpen}
        tenantId={tenantId}
        officeId={officeId}
        currencyCode={currencyCode}
        currencies={currencies}
        fixedClient={{ id: clientId, name: clientName }}
        onClose={() => setRecordOpen(false)}
      />

      <AdjustLedgerModal
        open={adjustOpen}
        tenantId={tenantId}
        officeId={officeId}
        clientId={clientId}
        clientName={clientName}
        currencyCode={currencyCode}
        currencies={currencies}
        onClose={() => setAdjustOpen(false)}
      />

      <VoidPaymentModal
        payment={voidTarget}
        tenantId={tenantId}
        officeId={officeId}
        onClose={() => setVoidTarget(null)}
      />
    </Stack>
  );
}
