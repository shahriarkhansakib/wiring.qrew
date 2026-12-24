"use client";

import React from "react";
import { Button, type DataTableColumn } from "@/components/ui";
import type { CurrencyCode, WalletDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import { formatDhakaDate } from "@/lib/summary-format";
import styles from "../office-views.module.css";

export function buildWalletColumns({
  officeCurrency,
  currencyReady,
  memberNameById,
  canSettle,
  canAdjust,
  onOpenStatement,
  onOpenSettle,
  onOpenAdjust,
}: {
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  memberNameById: ReadonlyMap<string, string>;
  canSettle: boolean;
  canAdjust: boolean;
  onOpenStatement: (row: WalletDto) => void;
  onOpenSettle: (row: WalletDto) => void;
  onOpenAdjust: (row: WalletDto) => void;
}): DataTableColumn<WalletDto>[] {
  return [
    {
      key: "name",
      header: "Wallet",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        `${row.name} ${memberNameById.get(row.ownerMembershipId.toLowerCase()) ?? ""}`,
      sortValue: (row) => row.name,
      render: (row, ctx) => {
        const ownerName = memberNameById.get(row.ownerMembershipId.toLowerCase());
        return (
          <div>
            <div>{ctx.highlight(row.name)}</div>
            {ownerName && ownerName !== row.name ? (
              <div className={styles.muted}>{ctx.highlight(ownerName)}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "balanceMinor",
      header: "Balance",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoneyOrNeutral(row.balanceMinor, officeCurrency),
      sortValue: (row) => row.balanceMinor,
      render: (row, ctx) => (
        <span className={row.balanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {ctx.highlight(formatMoneyOrNeutral(row.balanceMinor, officeCurrency))}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
      sortable: true,
      sortValue: (row) => row.createdAt,
      render: (row) => <span className={styles.mono}>{formatDhakaDate(row.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          <Button size="sm" variant="secondary" onClick={() => onOpenStatement(row)}>
            Statement
          </Button>
          {canSettle ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={!currencyReady}
              onClick={() => onOpenSettle(row)}
            >
              Settle
            </Button>
          ) : null}
          {canAdjust ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={!currencyReady}
              onClick={() => onOpenAdjust(row)}
            >
              Adjust
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
}
