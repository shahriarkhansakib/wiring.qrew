"use client";

import React, { useState } from "react";
import {
  useCommerceOfficeSettings,
  useOfficeSettings,
  useOfficeWalletTransactions,
  useOfficeWallets,
} from "@/api";
import {
  Badge,
  Button,
  DataTable,
  Drawer,
  type DataTableColumn,
} from "@/components/ui";
import type { OfficeWalletDto, OfficeWalletTransactionDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { useTerms } from "@/lib/terms";

export function OfficeWalletsView({
  officeId,
  tenantId,
}: {
  officeId: string;
  tenantId?: string;
}) {
  const terms = useTerms();
  const [selectedWallet, setSelectedWallet] = useState<OfficeWalletDto | null>(null);
  const commerceSettingsQuery = useCommerceOfficeSettings(tenantId ?? "", tenantId ? officeId : "");
  const legacySettingsQuery = useOfficeSettings(tenantId ? "" : officeId);
  const settingsQuery = tenantId ? commerceSettingsQuery : legacySettingsQuery;
  const walletsQuery = useOfficeWallets(officeId);
  const txnsQuery = useOfficeWalletTransactions(officeId, selectedWallet?.id ?? "");

  const walletColumns: DataTableColumn<OfficeWalletDto>[] = [
    {
      key: "staffName",
      header: "Staff",
      sortable: true,
      filterable: true,
      filterValue: (row) => `${row.staffName} ${row.staffEmail}`,
      sortValue: (row) => row.staffName,
      render: (row, ctx) => (
        <div>
          <div>{ctx.highlight(row.staffName)}</div>
          <div className={styles.muted}>{ctx.highlight(row.staffEmail)}</div>
        </div>
      ),
    },
    {
      key: "officeRole",
      header: "Role",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.officeRole,
      sortValue: (row) => row.officeRole,
      render: (row, ctx) => ctx.highlight(row.officeRole),
    },
    {
      key: "staffStatus",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.staffStatus,
      sortValue: (row) => row.staffStatus,
      render: (row) => (
        <Badge variant={row.staffStatus === "active" ? "success" : "warning"}>
          {row.staffStatus}
        </Badge>
      ),
    },
    {
      key: "balanceMinor",
      header: "Balance",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.balanceMinor, row.currency),
      sortValue: (row) => row.balanceMinor,
      render: (row, ctx) => (
        <span className={row.balanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {ctx.highlight(formatMoney(row.balanceMinor, row.currency))}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ledger",
      align: "right",
      hideable: false,
      render: (row) => (
        <Button size="sm" variant="secondary" onClick={() => setSelectedWallet(row)}>
          View Ledger
        </Button>
      ),
    },
  ];

  const txnColumns: DataTableColumn<OfficeWalletTransactionDto>[] = [
    {
      key: "type",
      header: "Type",
      sortable: true,
      filterable: true,
      filterValue: (row) => (row.referenceType === "expense_reversal" ? "reversal" : row.type),
      sortValue: (row) => row.type,
      render: (row) => (
        <Badge
          variant={
            row.referenceType === "expense_reversal"
              ? "info"
              : row.type === "credit"
                ? "success"
                : "danger"
          }
        >
          {row.referenceType === "expense_reversal" ? "reversal" : row.type}
        </Badge>
      ),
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
      render: (row, ctx) =>
        `${row.type === "credit" ? "+" : "-"}${ctx.highlight(formatMoney(row.amountMinor, row.currency))}`,
    },
    {
      key: "balanceAfterMinor",
      header: "Balance After",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoney(row.balanceAfterMinor, row.currency),
      sortValue: (row) => row.balanceAfterMinor,
      render: (row, ctx) => (
        <span className={row.balanceAfterMinor < 0 ? styles.negativeAmount : undefined}>
          {ctx.highlight(formatMoney(row.balanceAfterMinor, row.currency))}
        </span>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.actionsRow}>
            <h1 className={styles.title}>Staff Wallets</h1>
            {settingsQuery.data?.currency ? (
              <Badge variant="mono">{settingsQuery.data.currency}</Badge>
            ) : null}
          </div>
          <p className={styles.subtitle}>
            Track wallet balances and immutable ledger entries. Negative balances indicate expenses
            exceeding disbursements.
          </p>
        </div>
      </div>

      {settingsQuery.isError ? (
        <OfficeQueryErrorAlert
          title={`Failed to load ${terms.office} settings`}
          error={settingsQuery.error}
          onRetry={() => settingsQuery.refetch()}
        />
      ) : walletsQuery.isError ? (
        <OfficeQueryErrorAlert error={walletsQuery.error} onRetry={() => walletsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel={`${terms.Office} wallets`}
          enableToolbar
          searchPlaceholder="Search staff wallets..."
          columns={walletColumns}
          rows={walletsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={walletsQuery.isPending || settingsQuery.isPending}
          emptyTitle="No staff wallets"
          emptyDescription={`Staff wallets are provisioned automatically for ${terms.office} ${terms.members}.`}
        />
      )}

      <Drawer
        open={Boolean(selectedWallet)}
        onClose={() => setSelectedWallet(null)}
        title={selectedWallet ? `${selectedWallet.staffName} — Ledger` : "Wallet Ledger"}
        description={
          selectedWallet
            ? `Current balance: ${formatMoney(selectedWallet.balanceMinor, selectedWallet.currency)}`
            : undefined
        }
      >
        {txnsQuery.isError ? (
          <OfficeQueryErrorAlert error={txnsQuery.error} onRetry={() => txnsQuery.refetch()} />
        ) : (
          <DataTable
            ariaLabel="Wallet ledger transactions"
            enableToolbar
            searchPlaceholder="Search ledger entries..."
            columns={txnColumns}
            rows={txnsQuery.data?.items ?? []}
            rowKey={(row) => row.id}
            isLoading={txnsQuery.isPending}
            emptyTitle="No ledger entries"
            emptyDescription="Disbursements and expenses will appear here."
          />
        )}
      </Drawer>
    </div>
  );
}
