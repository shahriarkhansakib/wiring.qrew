import React from "react";
import { Select } from "@/components/ui";
import type { CurrencyBalanceDto } from "@/contracts";
import { formatSignedBalance } from "./finances-helpers";
import styles from "./OfficeFinancesView.module.css";

interface LedgerCurrencySelectProps {
  readonly balances: readonly CurrencyBalanceDto[];
  readonly value: string;
  readonly onChange: (currency: string) => void;
}

/** Short, so the closed field shows it whole: `USD $4,450.56`, `USD $250 credit`. */
function describe({ currency, balanceMinor }: CurrencyBalanceDto): string {
  const { display, tone } = formatSignedBalance(balanceMinor, currency);
  return `${currency} ${display}${tone === "credit" ? " credit" : ""}`;
}

/** Which of the client's balances the ledger shows; nothing to choose when there is only one. */
export function LedgerCurrencySelect({ balances, value, onChange }: LedgerCurrencySelectProps) {
  if (balances.length < 2) return null;
  return (
    <div className={styles.selectField}>
      <Select
        label="Currency"
        value={value}
        options={balances.map((balance) => ({ value: balance.currency, label: describe(balance) }))}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
