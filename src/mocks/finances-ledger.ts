/** Balances and statements of the finance mock: per client and currency, never added together. */
import type {
  ClientBalanceDto,
  CurrencyBalanceDto,
  FinanceSummaryDto,
  LedgerEntryDto,
  LedgerStatementDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getCommerceOfficeState } from "./commerce-products-state";
import {
  financeOfficeCurrency,
  todayDateString,
  toPaymentDto,
  type OfficeFinancesState,
  type StoredLedgerEntry,
} from "./finances-state";

export function sortEntriesChronologically(entries: readonly StoredLedgerEntry[]): StoredLedgerEntry[] {
  return [...entries].sort((a, b) => {
    if (a.occurredOn !== b.occurredOn) return a.occurredOn.localeCompare(b.occurredOn);
    if (a.createdAt !== b.createdAt) return a.createdAt.localeCompare(b.createdAt);
    return a.id.localeCompare(b.id);
  });
}

const sameId = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const withCredit = (currency: string, balanceMinor: number): CurrencyBalanceDto => ({
  currency,
  balanceMinor,
  availableCreditMinor: Math.max(0, -balanceMinor),
});

/** One client's total per currency, zero ones included. */
function totalsByCurrency(
  entries: readonly StoredLedgerEntry[],
  clientId: string,
  officeCurrency: string,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (!sameId(entry.clientId, clientId)) continue;
    const currency = entry.currency ?? officeCurrency;
    totals.set(currency, (totals.get(currency) ?? 0) + entry.amountMinor);
  }
  return totals;
}

/** The statement of one currency. `balances` lists every currency, the office's always. */
export function buildClientStatement(
  entries: readonly StoredLedgerEntry[],
  clientId: string,
  options: { officeCurrency: string; currency?: string; from?: string; to?: string },
): Omit<LedgerStatementDto, "clientId" | "meta"> {
  const { officeCurrency, from, to } = options;
  const currency = options.currency ?? officeCurrency;
  const clientEntries = sortEntriesChronologically(
    entries.filter(
      (e) => sameId(e.clientId, clientId) && (e.currency ?? officeCurrency) === currency,
    ),
  );

  let running = 0;
  let openingBalanceMinor = 0;
  let closingBalanceMinor = 0;
  const items: LedgerEntryDto[] = [];

  for (const entry of clientEntries) {
    running += entry.amountMinor;
    if (from && entry.occurredOn < from) {
      openingBalanceMinor += entry.amountMinor;
      closingBalanceMinor += entry.amountMinor;
      continue;
    }
    if (to && entry.occurredOn > to) continue;
    closingBalanceMinor += entry.amountMinor;
    items.push({ ...entry, currency, balanceAfterMinor: running });
  }

  const totals = totalsByCurrency(entries, clientId, officeCurrency);
  return {
    currency,
    balances: [...new Set([officeCurrency, currency, ...[...totals.keys()].sort()])].map((code) =>
      withCredit(code, totals.get(code) ?? 0),
    ),
    openingBalanceMinor,
    closingBalanceMinor,
    balanceMinor: running,
    availableCreditMinor: Math.max(0, -running),
    items,
  };
}

/**
 * Every client with entries, with each currency that is not settled. `balanceMinor` is in
 * `currency`, else in the office's; currencies are never added together.
 */
export function computeAllClientBalances(
  db: DataStore,
  tenantId: string,
  officeId: string,
  state: OfficeFinancesState,
  currency?: string,
): ClientBalanceDto[] {
  const officeCurrency = financeOfficeCurrency(db, officeId);
  const shown = currency ?? officeCurrency;
  const { customers } = getCommerceOfficeState(db, tenantId, officeId);
  const clientIds = new Map(state.entries.map((e) => [e.clientId.toLowerCase(), e.clientId]));

  return [...clientIds.values()].map((clientId) => {
    const totals = totalsByCurrency(state.entries, clientId, officeCurrency);
    const paidOn = state.payments
      .filter(
        (p) =>
          p.status === "recorded" &&
          sameId(p.clientId, clientId) &&
          (!currency || (p.currency ?? officeCurrency) === currency),
      )
      .map((p) => p.paidOn)
      .sort();
    const { balanceMinor, availableCreditMinor } = withCredit(shown, totals.get(shown) ?? 0);
    return {
      clientId,
      clientName: customers.find((c) => sameId(c.id, clientId))?.name ?? "Client",
      balanceMinor,
      availableCreditMinor,
      balances: [...totals]
        .filter(([, total]) => total !== 0)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([code, total]) => withCredit(code, total)),
      lastPaymentOn: paidOn.at(-1) ?? null,
    };
  });
}

/** A new entry with the balance of its own currency after it. */
export function toEntryDto(
  entries: readonly StoredLedgerEntry[],
  entry: StoredLedgerEntry,
  officeCurrency: string,
) {
  return buildClientStatement(entries, entry.clientId, {
    officeCurrency,
    currency: entry.currency ?? officeCurrency,
  }).items.find((e) => e.id === entry.id)!;
}

/** The three totals for every currency in use, the office's first. */
export function buildFinanceSummary(
  db: DataStore,
  tenantId: string,
  officeId: string,
  state: OfficeFinancesState,
  empty: boolean,
): FinanceSummaryDto {
  const officeCurrency = financeOfficeCurrency(db, officeId);
  const balances = empty
    ? []
    : computeAllClientBalances(db, tenantId, officeId, state).flatMap((b) => b.balances);
  const monthPrefix = todayDateString().slice(0, 7);
  const collected = empty
    ? []
    : state.payments
        .filter((p) => p.status === "recorded" && p.paidOn.startsWith(monthPrefix))
        .map((p) => toPaymentDto(p, officeCurrency));
  const others = [...balances, ...collected].map((x) => x.currency).sort();

  const byCurrency = [...new Set([officeCurrency, ...others])].map((currency) => {
    const own = balances.filter((b) => b.currency === currency);
    return {
      currency,
      totalOwedMinor: own.reduce((sum, b) => sum + Math.max(0, b.balanceMinor), 0),
      totalCreditMinor: own.reduce((sum, b) => sum + b.availableCreditMinor, 0),
      collectedThisMonthMinor: collected
        .filter((p) => p.currency === currency)
        .reduce((sum, p) => sum + p.amountMinor, 0),
    };
  });
  const { totalOwedMinor, totalCreditMinor, collectedThisMonthMinor } = byCurrency[0]!;
  return { totalOwedMinor, totalCreditMinor, collectedThisMonthMinor, byCurrency };
}
