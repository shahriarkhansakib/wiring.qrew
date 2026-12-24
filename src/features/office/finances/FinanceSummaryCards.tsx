"use client";

import React from "react";
import { useFinanceSummary } from "@/api";
import { Grid, Skeleton, Stack, StatCard } from "@/components/ui";
import { formatMoney } from "@/lib/money";
import { OfficeQueryErrorAlert } from "../office-ui-helpers";
import styles from "./OfficeFinancesView.module.css";

interface FinanceSummaryCardsProps {
  readonly tenantId: string;
  readonly officeId: string;
}

/** What clients owe and paid, one row of cards per currency: currencies are never added up. */
export function FinanceSummaryCards({ tenantId, officeId }: FinanceSummaryCardsProps) {
  const summary = useFinanceSummary(tenantId, officeId);

  if (summary.isLoading) {
    return (
      <Grid columns={{ base: 1, sm: 3 }} gap="4" className={styles.summaryGrid}>
        <Skeleton height="96px" />
        <Skeleton height="96px" />
        <Skeleton height="96px" />
      </Grid>
    );
  }
  if (summary.error) {
    return (
      <OfficeQueryErrorAlert
        error={summary.error}
        title="Could not load finance summary"
        onRetry={() => void summary.refetch()}
      />
    );
  }
  const rows = summary.data?.byCurrency ?? [];
  const several = rows.length > 1;

  return (
    <Stack gap="4">
      {rows.map((row) => {
        const label = (text: string) => (several ? `${text} (${row.currency})` : text);
        return (
          <Grid
            key={row.currency}
            columns={{ base: 1, sm: 3 }}
            gap="4"
            className={styles.summaryGrid}
          >
            <StatCard
              label={label("Total owed")}
              value={formatMoney(row.totalOwedMinor, row.currency)}
              hint="Sum of positive client balances"
            />
            <StatCard
              label={label("Total credit")}
              value={formatMoney(row.totalCreditMinor, row.currency)}
              hint="Client credit held on account"
            />
            <StatCard
              label={label("Collected this month")}
              value={formatMoney(row.collectedThisMonthMinor, row.currency)}
              hint="Recorded payments this month"
            />
          </Grid>
        );
      })}
    </Stack>
  );
}
