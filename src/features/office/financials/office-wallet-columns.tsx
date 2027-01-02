"use client";

import React from "react";
import { Button, type DataTableColumn, type ServerTableSpec } from "@/components/ui";
import type { CurrencyCode, ListWalletsQuery, WalletDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import { formatDhakaDate } from "@/lib/summary-format";
import styles from "../office-views.module.css";

/** What `GET /wallets` sorts by, per column. Every value is one wallet's own, so none is a filter. */
export const WALLET_LIST: ServerTableSpec<ListWalletsQuery> = {
  sort: { name: "name", balanceMinor: "balance", createdAt: "created" },
};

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
      render: (row, ctx) => {
        const ownerName = memberNameById.get(row.ownerMembershipId.toLowerCase());
        return (
          <div>
            <div>{ctx.highlight(row.name)}</div>
            {ownerName && ownerName !== row.name ? (
              <div className={styles.muted}>{ownerName}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "balanceMinor",
      header: "Balance",
      align: "right",
      render: (row) => (
        <span className={row.balanceMinor < 0 ? styles.negativeAmount : styles.positiveAmount}>
          {formatMoneyOrNeutral(row.balanceMinor, officeCurrency)}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Created",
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
