// @upstream shahriarkhansakib/qrew1#10
// PROPOSED ADDITION TO qrew1 — not in qrew1 yet. Listed in the "Proposed changes to qrew1"
// table in src/contracts/AGENTS.md.
import { z } from "zod";

/**
 * Circulating ISO 4217 currencies and their minor-unit exponent (how many decimal places one
 * major unit has: USD 2 → cents, JPY 0, KWD 3). Amounts in the API are always integers in
 * minor units of the plan's currency, so this table is what turns `12345` into `123.45`.
 *
 * Funds, precious metals, SDR and withdrawn codes (ANG, HRK, SLL, ...) are not accepted.
 */
const THREE_DECIMAL = ["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"] as const;

const ZERO_DECIMAL = [
  "BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "VND", "VUV",
  "XAF", "XOF", "XPF",
] as const;

const TWO_DECIMAL = [
  "AED", "AFN", "ALL", "AMD", "AOA", "ARS", "AUD", "AWG", "AZN", "BAM", "BBD", "BDT", "BGN",
  "BMD", "BND", "BOB", "BRL", "BSD", "BTN", "BWP", "BYN", "BZD", "CAD", "CDF", "CHF", "CNY",
  "COP", "CRC", "CUP", "CVE", "CZK", "DKK", "DOP", "DZD", "EGP", "ERN", "ETB", "EUR", "FJD",
  "FKP", "GBP", "GEL", "GHS", "GIP", "GMD", "GTQ", "GYD", "HKD", "HNL", "HTG", "HUF", "IDR",
  "ILS", "INR", "IRR", "JMD", "KES", "KGS", "KHR", "KPW", "KYD", "KZT", "LAK", "LBP", "LKR",
  "LRD", "LSL", "MAD", "MDL", "MGA", "MKD", "MMK", "MNT", "MOP", "MRU", "MUR", "MVR", "MWK",
  "MXN", "MYR", "MZN", "NAD", "NGN", "NIO", "NOK", "NPR", "NZD", "PAB", "PEN", "PGK", "PHP",
  "PKR", "PLN", "QAR", "RON", "RSD", "RUB", "SAR", "SBD", "SCR", "SDG", "SEK", "SGD", "SHP",
  "SLE", "SOS", "SRD", "SSP", "STN", "SVC", "SYP", "SZL", "THB", "TJS", "TMT", "TOP", "TRY",
  "TTD", "TWD", "TZS", "UAH", "USD", "UYU", "UZS", "VED", "VES", "WST", "XCD", "XCG", "YER",
  "ZAR", "ZMW", "ZWG",
] as const;

export const CURRENCY_MINOR_UNITS: Readonly<Record<string, number>> = Object.freeze({
  ...Object.fromEntries(TWO_DECIMAL.map((code) => [code, 2])),
  ...Object.fromEntries(ZERO_DECIMAL.map((code) => [code, 0])),
  ...Object.fromEntries(THREE_DECIMAL.map((code) => [code, 3])),
});

/** Every accepted code, sorted A–Z. */
export const CURRENCY_CODES: readonly string[] = Object.freeze(
  Object.keys(CURRENCY_MINOR_UNITS).sort()
);

export function isCurrencyCode(value: string): boolean {
  return Object.prototype.hasOwnProperty.call(CURRENCY_MINOR_UNITS, value);
}

/** An ISO 4217 code from the table above, upper case (`BDT`, `USD`). */
export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, "Expected an upper-case ISO 4217 currency code")
  .refine(isCurrencyCode, "Unknown ISO 4217 currency code");

export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

/**
 * The largest amount the API accepts: 10^12 minor units (10 billion USD, 1 trillion JPY). It
 * keeps every amount, and sums of many amounts, far inside Number.MAX_SAFE_INTEGER.
 */
export const MAX_MINOR_AMOUNT = 1_000_000_000_000;

/**
 * An amount in integer minor units (poisha, cents), never a float. Fractions of a minor unit,
 * negatives and amounts above MAX_MINOR_AMOUNT are rejected.
 */
export const MinorAmountSchema = z.int().min(0).max(MAX_MINOR_AMOUNT);
