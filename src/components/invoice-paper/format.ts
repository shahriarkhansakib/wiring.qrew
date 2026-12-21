import type { ComputedColumn } from "@/lib/formula";

const PLAIN_DECIMAL_RE = /^-?\d+(\.\d+)?$/;

/**
 * Returns a trimmed non-empty string or `null` for blank/missing values.
 */
export function cleanOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Formats a plain decimal string with thousands grouping (`1,250,000.00`) using
 * pure string manipulation (never floating-point arithmetic).
 */
export function formatGroupedDecimal(value: string, fixedDecimals?: number): string {
  const trimmed = value.trim();
  if (!PLAIN_DECIMAL_RE.test(trimmed)) {
    return trimmed;
  }

  const isNegative = trimmed.startsWith("-");
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [rawInt = "0", rawFrac = ""] = unsigned.split(".");

  const normalizedInt = rawInt.replace(/^0+(?=\d)/, "") || "0";
  const groupedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const sign = isNegative ? "-" : "";

  if (fixedDecimals !== undefined) {
    if (fixedDecimals <= 0) {
      return `${sign}${groupedInt}`;
    }
    const paddedFrac = rawFrac.slice(0, fixedDecimals).padEnd(fixedDecimals, "0");
    return `${sign}${groupedInt}.${paddedFrac}`;
  }

  return rawFrac.length > 0 ? `${sign}${groupedInt}.${rawFrac}` : `${sign}${groupedInt}`;
}

/**
 * Formats a monetary amount with its ISO 4217 currency code (`BDT 12,500.00`).
 */
export function formatCurrencyAmount(
  amount: string,
  currency: string,
  minorDigits: number
): string {
  const formatted = formatGroupedDecimal(amount, minorDigits);
  const code = currency.trim().toUpperCase();
  return code ? `${code} ${formatted}` : formatted;
}

/**
 * Formats a single table cell according to its column type and role.
 * Non-numeric text (including Unicode/Bangla) is returned verbatim.
 */
export function formatCellValue(
  raw: string | undefined,
  column: ComputedColumn,
  minorDigits: number
): string {
  if (raw === undefined || raw === null) {
    return "";
  }
  if (column.type === "number" && PLAIN_DECIMAL_RE.test(raw.trim())) {
    if (column.role === "amount") {
      return formatGroupedDecimal(raw, minorDigits);
    }
    return formatGroupedDecimal(raw);
  }
  return raw;
}
