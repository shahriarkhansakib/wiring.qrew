"use client";

import React from "react";
import { Badge, DataTable, Drawer, type BadgeVariant, type DataTableColumn } from "@/components/ui";
import type {
  CurrencyCode,
  WalletDto,
  WalletTransactionDto,
  WalletTransactionKind,
} from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import { formatDhakaDate } from "@/lib/summary-format";
import { OfficeQueryErrorAlert, ServerPaginationBar } from "../office-ui-helpers";
import styles from "../office-views.module.css";

const KIND_BADGE: Record<WalletTransactionKind, BadgeVariant> = {
  disbursement: "success",
  reimbursement: "success",
  expense_void: "info",
  expense: "danger",
  return: "warning",
  adjustment: "neutral",
};

const KIND_LABEL: Record<WalletTransactionKind, string> = {
  disbursement: "Disbursement",
  expense: "Expense",
  expense_void: "Expense Void",
  return: "Return",
  reimbursement: "Reimbursement",
  adjustment: "Adjustment",
};

interface WalletStatementProps {
  officeCurrency: CurrencyCode | undefined;
  items: readonly WalletTransactionDto[];
  meta: { page: number; totalPages: number; totalItems: number } | undefined;
  page: number;
  onPageChange: (nextPage: number) => void;
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
}

/** The ledger entries of one wallet, in the drawer and on the "my wallet" page. */
export function WalletStatementTable({
  officeCurrency,
  items,
  meta,
  page,
  onPageChange,
  isPending,
  isError,
  error,
  onRetry,
}: WalletStatementProps) {
  const txnColumns: DataTableColumn<WalletTransactionDto>[] = [
    {
      key: "createdAt",
      header: "Date",
      sortable: true,
      filterable: true,
      filterValue: (row) => formatDhakaDate(row.createdAt),
      sortValue: (row) => row.createdAt,
      render: (row, ctx) => (
        <span className={styles.mono}>{ctx.highlight(formatDhakaDate(row.createdAt))}</span>
      ),
    },
    {
      key: "kind",
      header: "Kind",
      sortable: true,
      filterable: true,
      filterValue: (row) => KIND_LABEL[row.kind],
      sortValue: (row) => row.kind,
      render: (row) => <Badge variant={KIND_BADGE[row.kind]}>{KIND_LABEL[row.kind]}</Badge>,
    },
    {
      key: "reason",
      header: "Reason / Note",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.reason ?? row.note ?? "",
      sortValue: (row) => row.reason ?? row.note ?? "",
      render: (row, ctx) => {
        const text = row.reason ?? row.note;
        return text ? ctx.highlight(text) : "—";
      },
    },
    {
      key: "amountMinor",
      header: "Amount",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoneyOrNeutral(row.amountMinor, officeCurrency),
      sortValue: (row) => row.amountMinor,
      render: (row, ctx) => (
        <span className={row.amountMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {row.amountMinor > 0 ? "+" : ""}
          {ctx.highlight(formatMoneyOrNeutral(row.amountMinor, officeCurrency))}
        </span>
      ),
    },
    {
      key: "balanceAfterMinor",
      header: "Balance After",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoneyOrNeutral(row.balanceAfterMinor, officeCurrency),
      sortValue: (row) => row.balanceAfterMinor,
      render: (row, ctx) => (
        <span className={row.balanceAfterMinor < 0 ? styles.negativeAmount : undefined}>
          {ctx.highlight(formatMoneyOrNeutral(row.balanceAfterMinor, officeCurrency))}
        </span>
      ),
    },
  ];

  if (isError) return <OfficeQueryErrorAlert error={error} onRetry={onRetry} />;

  return (
    <>
      <DataTable
        ariaLabel="Wallet statement transactions"
        enableToolbar
        pageOnly={(meta?.totalPages ?? 1) > 1}
        searchPlaceholder={(meta?.totalPages ?? 1) > 1 ? "Search this page..." : "Search..."}
        columns={txnColumns}
        rows={[...items]}
        rowKey={(row) => row.id}
        isLoading={isPending}
        emptyTitle="No ledger entries"
        emptyDescription="Disbursements, expenses, settlements, and adjustments will appear here."
      />
      <ServerPaginationBar
        meta={meta}
        page={page}
        onPageChange={onPageChange}
        itemLabel="entries"
      />
    </>
  );
}

export function OfficeWalletStatementDrawer({
  selectedWallet,
  balanceMinor,
  onClose,
  ...statement
}: WalletStatementProps & {
  selectedWallet: WalletDto | null;
  balanceMinor: number;
  onClose: () => void;
}) {
  return (
    <Drawer
      size="lg"
      open={Boolean(selectedWallet)}
      onClose={onClose}
      title={selectedWallet ? `${selectedWallet.name} — Statement` : "Wallet Statement"}
      description={
        selectedWallet
          ? `Current balance: ${formatMoneyOrNeutral(balanceMinor, statement.officeCurrency)}${balanceMinor < 0 ? " (Negative)" : ""}`
          : undefined
      }
    >
      <WalletStatementTable {...statement} />
    </Drawer>
  );
}
