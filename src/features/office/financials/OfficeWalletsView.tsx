"use client";

import React, { useState } from "react";
import { useOfficeSettings, useOfficeWalletTransactions, useOfficeWallets } from "@/api";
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

export function OfficeWalletsView({ officeId }: { officeId: string }) {
  const [selectedWallet, setSelectedWallet] = useState<OfficeWalletDto | null>(null);
  const settingsQuery = useOfficeSettings(officeId);
  const walletsQuery = useOfficeWallets(officeId);
  const txnsQuery = useOfficeWalletTransactions(officeId, selectedWallet?.id ?? "");

  const walletColumns: DataTableColumn<OfficeWalletDto>[] = [
    {
      key: "staffName",
      header: "Staff",
      render: (row) => (
        <div>
          <div>{row.staffName}</div>
          <div className={styles.muted}>{row.staffEmail}</div>
        </div>
      ),
    },
    {
      key: "officeRole",
      header: "Role",
      render: (row) => row.officeRole,
    },
    {
      key: "staffStatus",
      header: "Status",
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
      render: (row) => (
        <span className={row.balanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {formatMoney(row.balanceMinor, row.currency)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Ledger",
      align: "right",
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
      render: (row) => row.description,
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      render: (row) =>
        `${row.type === "credit" ? "+" : "-"}${formatMoney(row.amountMinor, row.currency)}`,
    },
    {
      key: "balanceAfterMinor",
      header: "Balance After",
      align: "right",
      render: (row) => (
        <span className={row.balanceAfterMinor < 0 ? styles.negativeAmount : undefined}>
          {formatMoney(row.balanceAfterMinor, row.currency)}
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

      {walletsQuery.isError ? (
        <OfficeQueryErrorAlert error={walletsQuery.error} onRetry={() => walletsQuery.refetch()} />
      ) : (
        <DataTable
          ariaLabel="Office wallets"
          columns={walletColumns}
          rows={walletsQuery.data?.items ?? []}
          rowKey={(row) => row.id}
          isLoading={walletsQuery.isPending}
          emptyTitle="No staff wallets"
          emptyDescription="Staff wallets are provisioned automatically for office members."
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
