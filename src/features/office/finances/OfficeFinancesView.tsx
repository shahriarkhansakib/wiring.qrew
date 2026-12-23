"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useCommerceOfficeSettings, useFinanceBalances, useFinanceSummary } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import {
  Alert, Badge, Button, DataTable, EmptyState, Grid, Input, PageHeader,
  SegmentedPills, Select, Skeleton, Stack, StatCard, Tabs, type DataTableColumn,
} from "@/components/ui";
import type { BalanceFilter, ClientBalanceDto, PaymentDto } from "@/contracts";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import { ClientLedgerView } from "./ClientLedgerView";
import { FinancesPaymentsTab } from "./FinancesPaymentsTab";
import { formatAmountInOfficeCurrency, formatSignedBalance } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";
import { RecordPaymentModal } from "./RecordPaymentModal";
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
  } | null>(
    initialClientId ? { id: initialClientId, name: initialClientName || "Client" } : null,
  );
  const [activeTab, setActiveTab] = useState<"balances" | "payments">("balances");

  const [search, setSearch] = useState("");
  const [balanceFilter, setBalanceFilter] = useState<"all" | BalanceFilter>("all");
  const [sortBy, setSortBy] = useState<"balance" | "name">("balance");
  const [balancesPage, setBalancesPage] = useState(1);

  const [recordOpen, setRecordOpen] = useState(false);
  const [recordClient, setRecordClient] = useState<{ id: string; name: string } | null>(null);
  const [voidTarget, setVoidTarget] = useState<PaymentDto | null>(null);

  const settingsQuery = useCommerceOfficeSettings(tenantId, officeId);
  const currencyCode = settingsQuery.data?.currency ?? null;

  const summaryQuery = useFinanceSummary(tenantId, officeId, { enabled: canRead });
  const balancesQuery = useFinanceBalances(
    tenantId,
    officeId,
    {
      page: balancesPage,
      pageSize: PAGE_SIZE,
      sort: sortBy,
      order: sortBy === "name" ? "asc" : "desc",
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(balanceFilter !== "all" ? { filter: balanceFilter } : {}),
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
        currencyCode={currencyCode}
        onBack={() => setSelectedClient(null)}
      />
    );
  }

  const balanceColumns: DataTableColumn<ClientBalanceDto>[] = [
    {
      key: "clientName",
      header: "Client",
      render: (row) => <strong>{row.clientName}</strong>,
    },
    {
      key: "balanceMinor",
      header: "Balance",
      align: "right",
      render: (row) => {
        const bal = formatSignedBalance(row.balanceMinor, currencyCode);
        return (
          <div className={styles.balanceWrap}>
            <span className={styles.amountCell}>{bal.display}</span>
            <Badge variant={bal.badgeVariant}>{bal.badgeLabel}</Badge>
          </div>
        );
      },
    },
    {
      key: "availableCreditMinor",
      header: "Available credit",
      align: "right",
      render: (row) => (
        <span className={styles.amountCell}>
          {formatAmountInOfficeCurrency(row.availableCreditMinor, currencyCode)}
        </span>
      ),
    },
    {
      key: "lastPaymentOn",
      header: "Last payment",
      render: (row) => <span className={styles.mono}>{row.lastPaymentOn ?? "—"}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (row) => (
        <div className={styles.actionsRow}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setSelectedClient({ id: row.clientId, name: row.clientName })}
          >
            View ledger
          </Button>
          {canRecord ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setRecordClient({ id: row.clientId, name: row.clientName });
                setRecordOpen(true);
              }}
            >
              Record payment
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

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

      {summaryQuery.isLoading ? (
        <Grid columns={{ base: 1, sm: 3 }} gap="4" className={styles.summaryGrid}>
          <Skeleton height="96px" />
          <Skeleton height="96px" />
          <Skeleton height="96px" />
        </Grid>
      ) : summaryQuery.error ? (
        <OfficeQueryErrorAlert
          error={summaryQuery.error}
          title="Could not load finance summary"
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summaryQuery.data ? (
        <Grid columns={{ base: 1, sm: 3 }} gap="4" className={styles.summaryGrid}>
          <StatCard
            label="Total owed"
            value={formatAmountInOfficeCurrency(summaryQuery.data.totalOwedMinor, currencyCode)}
            hint="Sum of positive client balances"
          />
          <StatCard
            label="Total credit"
            value={formatAmountInOfficeCurrency(summaryQuery.data.totalCreditMinor, currencyCode)}
            hint="Client credit held on account"
          />
          <StatCard
            label="Collected this month"
            value={formatAmountInOfficeCurrency(
              summaryQuery.data.collectedThisMonthMinor,
              currencyCode
            )}
            hint="Recorded payments this month"
          />
        </Grid>
      ) : null}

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
              <div className={styles.searchField}>
                <Input
                  label="Search client"
                  value={search}
                  placeholder="Filter by client name"
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setBalancesPage(1);
                  }}
                />
              </div>
              <SegmentedPills
                activeId={balanceFilter}
                onChange={(val) => {
                  setBalanceFilter(val === "owed" || val === "credit" ? val : "all");
                  setBalancesPage(1);
                }}
                options={[
                  { id: "all", label: "All" },
                  { id: "owed", label: "Owed" },
                  { id: "credit", label: "Credit" },
                ]}
              />
            </div>

            <div className={styles.selectField}>
              <Select
                label="Sort by"
                value={sortBy}
                options={[
                  { value: "balance", label: "Highest balance" },
                  { value: "name", label: "Client name (A–Z)" },
                ]}
                onChange={(e) => {
                  setSortBy(e.target.value === "name" ? "name" : "balance");
                  setBalancesPage(1);
                }}
              />
            </div>
          </div>

          {balancesQuery.isLoading ? (
            <Skeleton height="220px" />
          ) : balancesQuery.error ? (
            <OfficeQueryErrorAlert
              error={balancesQuery.error}
              title="Could not load client balances"
              onRetry={() => void balancesQuery.refetch()}
            />
          ) : !balancesQuery.data || balancesQuery.data.items.length === 0 ? (
            <EmptyState
              icon="dollar"
              title="No non-zero client balances"
              description={
                search || balanceFilter !== "all"
                  ? "No clients match the current filters."
                  : "Client balances appear here once charges or payments are posted."
              }
            />
          ) : (
            <>
              <div className={styles.tableWrap}>
                <DataTable
                  columns={balanceColumns}
                  rows={balancesQuery.data.items}
                  rowKey={(row) => row.clientId}
                  ariaLabel="Client balances"
                />
              </div>
              {balancesQuery.data.meta.totalPages > 1 ? (
                <div className={styles.paginationBar}>
                  <span>
                    Page {balancesQuery.data.meta.page} of {balancesQuery.data.meta.totalPages} (
                    {balancesQuery.data.meta.totalItems} clients)
                  </span>
                  <div className={styles.actionsRow}>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={balancesPage <= 1}
                      onClick={() => setBalancesPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={balancesPage >= balancesQuery.data.meta.totalPages}
                      onClick={() => setBalancesPage((p) => p + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Stack>
      ) : (
        <FinancesPaymentsTab
          tenantId={tenantId}
          officeId={officeId}
          currencyCode={currencyCode}
          canRead={canRead}
          canVoid={canVoid}
          onVoidPayment={setVoidTarget}
        />
      )}

      <RecordPaymentModal
        open={recordOpen}
        tenantId={tenantId}
        officeId={officeId}
        currencyCode={currencyCode}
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
        currencyCode={currencyCode}
        onClose={() => setVoidTarget(null)}
      />
    </Stack>
  );
}
