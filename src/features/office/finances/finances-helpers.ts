import { isApiError } from "@/api";
import type { BadgeVariant } from "@/components/ui";
import { isCurrencyCode } from "@/contracts";
import type { ClientBalanceDto, LedgerEntryKind, PaymentStatus } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral, parseMajorInput } from "@/lib/money";
import { formatDhakaDate } from "@/lib/summary-format";

export interface FormattedBalance {
  readonly display: string;
  readonly tone: "owed" | "credit" | "settled";
  readonly badgeLabel: string;
  readonly badgeVariant: BadgeVariant;
}

export function formatAmountInOfficeCurrency(
  minor: number,
  currency: string | null | undefined
): string {
  return currency ? formatMoney(minor, currency) : formatMoneyOrNeutral(minor, null);
}

/**
 * Formats a signed client balance (`> 0` owed, `< 0` client credit, `0` settled).
 * Negative balances render as positive magnitude with a `"Credit"` indicator.
 */
export function formatSignedBalance(
  balanceMinor: number,
  currency: string | null | undefined
): FormattedBalance {
  if (balanceMinor < 0) {
    return {
      display: formatAmountInOfficeCurrency(Math.abs(balanceMinor), currency),
      tone: "credit",
      badgeLabel: "Credit",
      badgeVariant: "success",
    };
  }
  if (balanceMinor > 0) {
    return {
      display: formatAmountInOfficeCurrency(balanceMinor, currency),
      tone: "owed",
      badgeLabel: "Owed",
      badgeVariant: "warning",
    };
  }
  return {
    display: formatAmountInOfficeCurrency(0, currency),
    tone: "settled",
    badgeLabel: "Settled",
    badgeVariant: "neutral",
  };
}

/**
 * What clients owe, one line per currency that is owed; zero in the office currency when nothing is.
 * `rows` starts with the office currency. Any other amount names its currency, as `$` alone could be
 * several.
 */
export function owedLines(
  rows: readonly { readonly currency: string; readonly totalOwedMinor: number }[]
): string[] {
  const owed = rows.filter((row) => row.totalOwedMinor > 0);
  const officeCurrency = rows[0]?.currency;
  return (owed.length > 0 ? owed : rows.slice(0, 1)).map(({ currency, totalOwedMinor }) => {
    const amount = formatMoney(totalOwedMinor, currency);
    const named = currency === officeCurrency || amount.includes(currency);
    return named ? amount : `${amount} ${currency}`;
  });
}

/** Each currency once: the office's first, then the others by code. */
export function currencyChoices(
  officeCurrency: string | null,
  ...sources: readonly (readonly { readonly currency: string }[])[]
): string[] {
  const others = [...new Set(sources.flat().map((item) => item.currency))]
    .filter((code) => code !== officeCurrency)
    .sort();
  return officeCurrency ? [officeCurrency, ...others] : others;
}

/** The choices of a form that starts in `starting`, which is always one of them. */
export function currencyOptions(
  currencies: readonly string[],
  starting: string,
): { value: string; label: string }[] {
  const codes = currencies.includes(starting) ? currencies : [...currencies, starting];
  return codes.map((code) => ({ value: code, label: code }));
}

/** A currency from the address bar; `null` when it is not one. */
export function knownCurrency(code: string | null): string | null {
  return code && isCurrencyCode(code) ? code : null;
}

/** The currency to open a client's ledger in: the asked one, else one the client has a balance in. */
export function ledgerCurrency(
  client: Pick<ClientBalanceDto, "balanceMinor" | "balances">,
  shown: string,
): string {
  return client.balanceMinor !== 0 ? shown : (client.balances[0]?.currency ?? shown);
}

export function formatSignedEntryAmount(
  amountMinor: number,
  currency: string | null | undefined
): string {
  if (amountMinor === 0) return formatAmountInOfficeCurrency(0, currency);
  const abs = formatAmountInOfficeCurrency(Math.abs(amountMinor), currency);
  return amountMinor > 0 ? `+${abs}` : `-${abs}`;
}

export function formatLedgerKind(kind: LedgerEntryKind): {
  label: string;
  variant: BadgeVariant;
} {
  switch (kind) {
    case "charge":
      return { label: "Charge", variant: "warning" };
    case "charge_reversal":
      return { label: "Charge reversal", variant: "info" };
    case "payment":
      return { label: "Payment", variant: "success" };
    case "payment_reversal":
      return { label: "Voided payment", variant: "danger" };
    case "adjustment":
      return { label: "Adjustment", variant: "neutral" };
  }
}

export function formatPaymentStatus(status: PaymentStatus): {
  label: string;
  variant: BadgeVariant;
} {
  return status === "voided"
    ? { label: "Voided", variant: "danger" }
    : { label: "Recorded", variant: "success" };
}

export function parsePaymentAmountInput(
  input: string,
  currency: string
): { ok: true; minor: number } | { ok: false; message: string } {
  const parsed = parseMajorInput(input, currency, { noun: "amount" });
  if (!parsed.ok) return parsed;
  if (parsed.minor <= 0) {
    return { ok: false, message: "Amount must be greater than 0" };
  }
  return parsed;
}

export function parseAdjustmentAmountInput(
  input: string,
  direction: "charge" | "credit",
  currency: string
): { ok: true; minor: number } | { ok: false; message: string } {
  const parsed = parseMajorInput(input, currency, { noun: "amount" });
  if (!parsed.ok) return parsed;
  if (parsed.minor <= 0) {
    return { ok: false, message: "Amount must be greater than 0" };
  }
  return {
    ok: true,
    minor: direction === "credit" ? -parsed.minor : parsed.minor,
  };
}

export function validateDateRange(from: string, to: string): string | null {
  if (from && to && from > to) {
    return "Start date cannot be after end date.";
  }
  return null;
}

export function mapFinancesApiError(
  error: unknown,
  fallback: string
): { formError: string | null; fieldErrors: Record<string, string> } {
  if (isApiError(error)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422
        ? error.message || fallback
        : null;
    return { formError, fieldErrors };
  }
  return {
    formError: error instanceof Error ? error.message : fallback,
    fieldErrors: {},
  };
}

/** Today in Bangladesh, the day Qrew checks a payment date against. */
export function todayIsoDate(now: Date = new Date()): string {
  return formatDhakaDate(now.toISOString());
}
