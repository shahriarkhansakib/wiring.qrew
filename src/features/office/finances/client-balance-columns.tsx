import React from "react";
import { Badge, Button, Stack, type DataTableColumn } from "@/components/ui";
import type { ClientBalanceDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { formatSignedBalance } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

interface ClientBalanceColumnsOptions {
  /** Show this currency alone; `null` shows every one the client has a balance in. */
  readonly onlyCurrency: string | null;
  readonly onOpenLedger: (row: ClientBalanceDto) => void;
  /** `null` without the permission. */
  readonly onRecordPayment: ((row: ClientBalanceDto) => void) | null;
}

/** One line per currency in each money cell: currencies are never added together. */
export function clientBalanceColumns({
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
      render: (row) => <strong>{row.clientName}</strong>,
    },
    {
      key: "balanceMinor",
      header: "Balance",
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
      header: "",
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
