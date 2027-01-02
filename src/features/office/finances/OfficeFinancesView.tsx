"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCommerceOfficeSettings, useFinanceBalances } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert, Button, DataTable, PageHeader,
  SegmentedPills, Select, Skeleton, Stack, Tabs, useServerTable,
} from "@/components/ui";
import type { BalanceFilter, CurrencyCode, PaymentDto } from "@/contracts";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import { OfficeQueryErrorAlert, ServerPaginationBar } from "../office-ui-helpers";
import { ClientLedgerView } from "./ClientLedgerView";
import { FinancesPaymentsTab } from "./FinancesPaymentsTab";
import { FinanceSummaryCards } from "./FinanceSummaryCards";
import { BALANCE_LIST, clientBalanceColumns } from "./client-balance-columns";
import { knownCurrency, ledgerCurrency } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";
import { RecordPaymentModal } from "./RecordPaymentModal";
import { useCurrenciesInUse } from "./useCurrenciesInUse";
import { VoidPaymentModal } from "./VoidPaymentModal";

const PAGE_SIZE = 20;

interface OfficeFinancesViewProps {
  readonly tenantId: string;
  readonly officeId: string;
}

export function OfficeFinancesView({ tenantId, officeId }: OfficeFinancesViewProps) {
  const terms = useTerms();
  const { moduleLabels } = useEffectiveLabels();
  const scope = useMemo(
    () => ({ type: "office" as const, tenantId, officeId }),
    [tenantId, officeId]
  );

  const canRead = useCan("office.finance.ledger.read", scope).allowed;
  const canRecord = useCan("office.finance.ledger.record_payment", scope).allowed;
  const canVoid = useCan("office.finance.ledger.void_payment", scope).allowed;

  const searchParams = useSearchParams();
  const initialClientId = searchParams.get("clientId");
  const initialClientName = searchParams.get("clientName");
  const [selectedClient, setSelectedClient] = useState<{
    id: string;
    name: string;
    currency: string | null;
  } | null>(
    initialClientId ? {
          id: initialClientId,
          name: initialClientName || "Client",
          currency: knownCurrency(searchParams.get("currency")),
        }
      : null,
  );
  const [activeTab, setActiveTab] = useState<"balances" | "payments">("balances");

  const list = useServerTable(BALANCE_LIST);
  const [balanceFilter, setBalanceFilter] = useState<"all" | BalanceFilter>("all");
  const [balanceCurrency, setBalanceCurrency] = useState("");

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordClient, setRecordClient] = useState<{
    id: string;
    name: string;
    currency: string;
  } | null>(null);
  const [voidTarget, setVoidTarget] = useState<PaymentDto | null>(null);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const currencyCode = settingsQuery.data?.currency ?? null;

  const currencies = useCurrenciesInUse(tenantId, officeId, currencyCode);
  const balancesQuery = useFinanceBalances(
    tenantId,
    officeId,
    {
      ...list.query,
      pageSize: PAGE_SIZE,
      ...(balanceFilter !== "all" ? { filter: balanceFilter } : {}),
      ...(balanceCurrency ? { currency: balanceCurrency as CurrencyCode } : {}),
    },
    { enabled: canRead && !selectedClient }
  );

  const navLabel = moduleLabels?.finances?.nav ?? "Finances";

  if (!canRead) {
    return (
      <Stack gap="4" className={styles.page}>
        <PageHeader title={navLabel} />
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view ${navLabel.toLowerCase()} for this ${terms.office}.`}
        />
      </Stack>
    );
  }

  if (settingsQuery.isPending) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <PageHeader title={navLabel} />
        <Skeleton height="96px" />
      </Stack>
    );
  }
  if (settingsQuery.isError || !currencyCode) {
    return (
      <Stack gap="5" className={styles.page}>
        <PageHeader title={navLabel} />
        <OfficeQueryErrorAlert error={settingsQuery.error} title={`Could not load ${terms.office} currency`} onRetry={() => void settingsQuery.refetch()} />
      </Stack>
    );
  }

  if (selectedClient) {
    return (
      <ClientLedgerView
        tenantId={tenantId}
        officeId={officeId}
        clientId={selectedClient.id}
        clientName={selectedClient.name}
        officeCurrency={currencyCode}
        currencies={currencies}
        initialCurrency={selectedClient.currency}
        onBack={() => setSelectedClient(null)}
      />
    );
  }

  const shownCurrency = balanceCurrency || currencyCode;
  const balanceColumns = clientBalanceColumns({
    onlyCurrency: balanceCurrency || null,
    sortCurrency: currencies.length > 1 && !balanceCurrency ? shownCurrency : null,
    onOpenLedger: (row) =>
      setSelectedClient({
        id: row.clientId,
        name: row.clientName,
        currency: ledgerCurrency(row, shownCurrency),
      }),
    onRecordPayment: canRecord
      ? (row) => {
          setRecordClient({
            id: row.clientId,
            name: row.clientName,
            currency: ledgerCurrency(row, shownCurrency),
          });
          setRecordOpen(true);
        }
      : null,
  });

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={navLabel}
        description="Track client balances, ledgers, money receipts, and adjustments."
        actions={
          canRecord ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setRecordClient(null);
                setRecordOpen(true);
              }}
            >
              Record payment
            </Button>
          ) : null
        }
      />

      <FinanceSummaryCards tenantId={tenantId} officeId={officeId} />

      <Tabs
        ariaLabel="Finances sections"
        activeId={activeTab}
        onChange={(id) => setActiveTab(id === "payments" ? "payments" : "balances")}
        items={[
          { id: "balances", label: "Client balances" },
          { id: "payments", label: "Payments" },
        ]}
      />

      {activeTab === "balances" ? (
        <Stack gap="4">
          <div className={styles.toolbarRow}>
            <div className={styles.filterGroup}>
              <SegmentedPills
                activeId={balanceFilter}
                onChange={(val) => {
                  setBalanceFilter(val === "owed" || val === "credit" ? val : "all");
                  list.setPage(1);
                }}
                options={[
                  { id: "all", label: "All" },
                  { id: "owed", label: "Owed" },
                  { id: "credit", label: "Credit" },
                ]}
              />
            </div>

            {currencies.length > 1 ? (
              <div className={styles.selectField}>
                <Select
                  label="Currency"
                  value={balanceCurrency}
                  options={[
                    { value: "", label: "All currencies" },
                    ...currencies.map((code) => ({ value: code, label: code })),
                  ]}
                  onChange={(e) => {
                    setBalanceCurrency(e.target.value);
                    list.setPage(1);
                  }}
                />
              </div>
            ) : null}
          </div>

          <DataTable
            ariaLabel="Client balances"
            enableToolbar
            server={list.server}
            totalItems={balancesQuery.data?.meta.totalItems}
            onResetFilters={() => {
              setBalanceFilter("all");
              setBalanceCurrency("");
            }}
            searchPlaceholder="Search client name"
            columns={balanceColumns}
            rows={balancesQuery.data?.items ?? []}
            rowKey={(row) => row.clientId}
            isLoading={balancesQuery.isPending}
            emptyTitle="No non-zero client balances"
            emptyDescription={
              balanceFilter !== "all" || balanceCurrency
                ? "No clients match the current filters."
                : "Client balances appear here once charges or payments are posted."
            }
            error={
              balancesQuery.error ? (
                <OfficeQueryErrorAlert
                  error={balancesQuery.error}
                  title="Could not load client balances"
                  onRetry={() => void balancesQuery.refetch()}
                />
              ) : undefined
            }
          />
          <ServerPaginationBar
            meta={balancesQuery.data?.meta}
            page={list.page}
            onPageChange={list.setPage}
            itemLabel="clients"
          />
        </Stack>
      ) : (
        <FinancesPaymentsTab
          tenantId={tenantId}
          officeId={officeId}
          currencies={currencies}
          canRead={canRead}
          canVoid={canVoid}
          onVoidPayment={setVoidTarget}
        />
      )}

      <RecordPaymentModal
        open={recordOpen}
        tenantId={tenantId}
        officeId={officeId}
        currencyCode={recordClient?.currency ?? currencyCode}
        currencies={currencies}
        fixedClient={recordClient}
        onClose={() => {
          setRecordOpen(false);
          setRecordClient(null);
        }}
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
