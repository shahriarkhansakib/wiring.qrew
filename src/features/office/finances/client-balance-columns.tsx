import React from "react";
import { Badge, Button, Stack, type DataTableColumn, type ServerTableSpec } from "@/components/ui";
import type { ClientBalanceDto, ListBalancesQuery } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { formatSignedBalance } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

/** What `GET /finances/balances` sorts by, per column. */
export const BALANCE_LIST: ServerTableSpec<ListBalancesQuery> = {
  sort: { clientName: "name", balanceMinor: "balance" },
  defaultSort: { key: "balanceMinor", direction: "desc" },
};

interface ClientBalanceColumnsOptions {
  /** The currency the server sorts balances in; `null` when there is only one to see. */
  readonly sortCurrency: string | null;
  /** Show this currency alone; `null` shows every one the client has a balance in. */
  readonly onlyCurrency: string | null;
  readonly onOpenLedger: (row: ClientBalanceDto) => void;
  /** `null` without the permission. */
  readonly onRecordPayment: ((row: ClientBalanceDto) => void) | null;
}

/** One line per currency in each money cell: currencies are never added together. */
export function clientBalanceColumns({
  sortCurrency,
  onlyCurrency,
  onOpenLedger,
  onRecordPayment,
}: ClientBalanceColumnsOptions): DataTableColumn<ClientBalanceDto>[] {
  const shownBalances = (row: ClientBalanceDto) =>
    onlyCurrency ? row.balances.filter((b) => b.currency === onlyCurrency) : row.balances;

  return [
    {
      key: "clientName",
      header: "Client",
      render: (row, ctx) => <strong>{ctx.highlight(row.clientName)}</strong>,
    },
    {
      key: "balanceMinor",
      header: sortCurrency ? `Balance (sorts by ${sortCurrency})` : "Balance",
      align: "right",
      render: (row) => (
        <Stack gap="1" align="end">
          {shownBalances(row).map(({ currency, balanceMinor }) => {
            const bal = formatSignedBalance(balanceMinor, currency);
            return (
              <div key={currency} className={styles.balanceWrap}>
                <span className={styles.amountCell}>{bal.display}</span>
                <Badge variant={bal.badgeVariant}>{bal.badgeLabel}</Badge>
              </div>
            );
          })}
        </Stack>
      ),
    },
    {
      key: "availableCreditMinor",
      header: "Available credit",
      align: "right",
      render: (row) => (
        <Stack gap="1" align="end">
          {shownBalances(row).map(({ currency, availableCreditMinor }) => (
            <span key={currency} className={styles.amountCell}>
              {formatMoney(availableCreditMinor, currency)}
            </span>
          ))}
        </Stack>
      ),
    },
    {
      key: "lastPaymentOn",
      header: "Last payment",
      render: (row) => <span className={styles.mono}>{row.lastPaymentOn ?? "—"}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      hideable: false,
      align: "right",
      render: (row) => (
        <div className={styles.actionsRow}>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onOpenLedger(row)}
          >
            View ledger
          </Button>
          {onRecordPayment ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onRecordPayment(row)}
            >
              Record payment
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
}
