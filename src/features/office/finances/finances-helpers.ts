import { isApiError } from "@/api";
import type { BadgeVariant } from "@/components/ui";
import type { LedgerEntryKind, PaymentStatus } from "@/contracts";
import { formatMoney, formatMoneyOrNeutral, parseMajorInput } from "@/lib/money";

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

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
