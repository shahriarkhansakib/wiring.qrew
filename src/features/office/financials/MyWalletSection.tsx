"use client";

import React from "react";
import { Button, EmptyState, Section, Skeleton, StatCard } from "@/components/ui";
import type { CurrencyCode, WalletDto } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import styles from "../office-views.module.css";

/** One person's own wallet: balance on top, its statement (`children`) right under it. */
export function MyWalletSection({
  wallet,
  isPending,
  officeCurrency,
  currencyReady,
  balanceMinor,
  canSettle,
  canAdjust,
  onOpenSettle,
  onOpenAdjust,
  children,
}: {
  wallet: WalletDto | null;
  isPending: boolean;
  officeCurrency: CurrencyCode | undefined;
  currencyReady: boolean;
  balanceMinor: number;
  canSettle: boolean;
  canAdjust: boolean;
  onOpenSettle: (wallet: WalletDto) => void;
  onOpenAdjust: (wallet: WalletDto) => void;
  children: React.ReactNode;
}) {
  if (isPending) {
    return (
      <div role="status" aria-live="polite" aria-busy="true" aria-label="Loading your wallet">
        <Skeleton height="96px" />
      </div>
    );
  }
  if (!wallet) {
    return (
      <EmptyState
        variant="card"
        icon="dollar"
        title="You don't have a wallet yet"
        description="It opens by itself with your first requisition or expense. Request money or record an expense to start."
      />
    );
  }

  const hint =
    balanceMinor < 0
      ? "Below zero: you have spent more than you were given."
      : "Money you were given and have not spent or returned.";

  return (
    <>
      <StatCard
        label="Balance"
        value={formatMoneyOrNeutral(balanceMinor, officeCurrency)}
        hint={hint}
      />
      {canSettle || canAdjust ? (
        <div className={styles.actionsRow}>
          {canSettle ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={!currencyReady}
              onClick={() => onOpenSettle(wallet)}
            >
              Settle
            </Button>
          ) : null}
          {canAdjust ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={!currencyReady}
              onClick={() => onOpenAdjust(wallet)}
            >
              Adjust
            </Button>
          ) : null}
        </div>
      ) : null}
      <Section title="Statement">{children}</Section>
    </>
  );
}
