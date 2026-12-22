import { CURRENCY_MINOR_UNITS, MAX_MINOR_AMOUNT } from "@/contracts/proposed/currency";

/**
 * Money helpers. API amounts are integers in minor units of a currency (poisha, cents); the
 * UI shows and edits major units. Conversions go through decimal strings, so no amount is ever
 * multiplied or divided as a float: `12.34` → `"1234"` → 1234, and 1234 → `"12.34"`.
 */

const DEFAULT_EXPONENT = 2;

/** Decimal places of one major unit (USD 2, JPY 0, KWD 3). Unknown codes use 2. */
export function currencyExponent(currency: string): number {
  return CURRENCY_MINOR_UNITS[currency] ?? DEFAULT_EXPONENT;
}

/** 1234 (USD) → `"12.34"`; 5 (KWD) → `"0.005"`; 1200 (JPY) → `"1200"`. */
export function minorToMajorString(minor: number, currency: string): string {
  const exponent = currencyExponent(currency);
  const negative = minor < 0;
  const digits = String(Math.abs(Math.trunc(minor)));
  if (exponent === 0) return `${negative ? "-" : ""}${digits}`;
  const padded = digits.padStart(exponent + 1, "0");
  const whole = padded.slice(0, padded.length - exponent);
  const fraction = padded.slice(padded.length - exponent);
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

/** The same as a number, for the old store that keeps major units. */
export function minorToMajorNumber(minor: number, currency: string): number {
  return Number(minorToMajorString(minor, currency));
}

/**
 * A major-unit number from the old store (49, 12.5) → minor units, rounded to the currency's
 * precision through `toFixed`. Negative, NaN or infinite values become 0.
 */
export function majorNumberToMinor(major: number, currency: string): number {
  if (!Number.isFinite(major) || major <= 0) return 0;
  const exponent = currencyExponent(currency);
  const [whole, fraction = ""] = major.toFixed(exponent).split(".");
  const minor = Number(`${whole}${fraction}`);
  return Number.isSafeInteger(minor) ? minor : 0;
}

export type ParseMoneyResult = { ok: true; minor: number } | { ok: false; message: string };

/**
 * What a person typed in a price field (`"249"`, `"249.5"`, `"1,250.00"`) → minor units.
 * Rejects negatives, letters and more decimals than the currency has.
 */
export function parseMajorInput(
  input: string,
  currency: string,
  options?: { noun?: "price" | "amount" }
): ParseMoneyResult {
  const noun = options?.noun ?? "price";
  const article = noun === "amount" ? "an" : "a";
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, message: `Enter ${article} ${noun}` };
  // Commas are only accepted as thousands separators (1,250 or 1,250.50).
  if (trimmed.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(trimmed)) {
    return { ok: false, message: "Use commas only between groups of three digits" };
  }
  const value = trimmed.replace(/,/g, "");
  const match = /^(\d+)(?:\.(\d*))?$/.exec(value);
  if (!match) return { ok: false, message: "Enter a number of 0 or more" };
  const exponent = currencyExponent(currency);
  const fraction = match[2] ?? "";
  if (fraction.length > exponent) {
    return {
      ok: false,
      message:
        exponent === 0
          ? `${currency} has no decimal places`
          : `${currency} has at most ${exponent} decimal places`,
    };
  }
  const minor = Number(`${match[1]}${fraction.padEnd(exponent, "0")}`);
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_AMOUNT) {
    return { ok: false, message: `This ${noun} is too large` };
  }
  return { ok: true, minor };
}

/** Minor units → the text a person types in the price field (`"249"`, `"249.50"`). */
export function minorToInputValue(minor: number, currency: string): string {
  const major = minorToMajorString(minor, currency);
  return major.includes(".") && /\.0+$/.test(major) ? major.replace(/\.0+$/, "") : major;
}

/**
 * `৳12,500` / `$349` / `$12.50`: whole amounts show no decimals, others show the currency's
 * precision. Intl formats the decimal string exactly (no float conversion).
 */
export function formatMoney(minor: number, currency: string, locale = "en-US"): string {
  const exponent = currencyExponent(currency);
  const major = minorToMajorString(minor, currency);
  const hasFraction = exponent > 0 && !/\.0+$/.test(major);
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: hasFraction ? exponent : 0,
      maximumFractionDigits: exponent,
    }).format(major as unknown as number);
  } catch {
    return `${currency} ${major}`;
  }
}

/**
 * Formats minor units in `currency` when known, or as a neutral decimal number (2 decimals when
 * fractional, 0 when whole) when currency settings are unavailable — avoiding a wrong `$` symbol.
 */
export function formatMoneyOrNeutral(
  minor: number,
  currency?: string | null,
  locale = "en-US"
): string {
  const trimmed = currency?.trim();
  if (trimmed) {
    return formatMoney(minor, trimmed, locale);
  }
  const major = minorToMajorString(minor, "");
  const hasFraction = !/\.0+$/.test(major);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: hasFraction ? DEFAULT_EXPONENT : 0,
    maximumFractionDigits: DEFAULT_EXPONENT,
  }).format(major as unknown as number);
}

/** `BDT` → `Bangladeshi Taka`; the code itself when the runtime has no name. */
export function currencyName(currency: string, locale = "en"): string {
  try {
    return new Intl.DisplayNames([locale], { type: "currency" }).of(currency) ?? currency;
  } catch {
    return currency;
  }
}

/** A price the old store keeps in major units, formatted in the plan's currency (USD when unset). */
export function formatStorePrice(major: number | undefined | null, currency?: string | null): string {
  const code = currency || "USD";
  return formatMoney(majorNumberToMinor(Number(major ?? 0), code), code);
}
