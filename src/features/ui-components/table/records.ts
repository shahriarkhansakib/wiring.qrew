import type { ExpenseRecord } from "@/lib/types";
import { MONTH_NAMES } from "./types";

/** Clamps negative floating-point zero to positive zero. */
export function normalizeZero(val: number): number {
  return Math.abs(val) < 1e-9 ? 0 : val;
}

/** Checks whether a table cell value should count as empty or placeholder. */
export function isEmptyValue(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  const str = String(val).trim();
  return str === "" || str === "-" || str === "—" || str === "N/A" || str === "None";
}

/** Parses an expense date string into normalized Year, Month, Day, and timestamp parts. */
export function parseExpenseDateParts(dateStr: string): {
  year: string;
  monthIndex: number;
  monthName: string;
  dayNum: number;
  dateLabel: string;
  timestamp: number;
} {
  const trimmed = String(dateStr || "").trim();
  if (!trimmed || trimmed === "-") {
    return { year: "Undated", monthIndex: -1, monthName: "Undated", dayNum: -1, dateLabel: "Undated", timestamp: 0 };
  }
  const isoMatch = /^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/.exec(trimmed);
  if (isoMatch) {
    const yNum = parseInt(isoMatch[1], 10);
    const mIdx = Math.max(0, Math.min(11, parseInt(isoMatch[2], 10) - 1));
    const dNum = isoMatch[3] ? parseInt(isoMatch[3], 10) : 1;
    const dObj = new Date(yNum, mIdx, dNum);
    const label = `${MONTH_NAMES[mIdx].slice(0, 3)} ${String(dNum).padStart(2, "0")}, ${yNum}`;
    return {
      year: isoMatch[1],
      monthIndex: mIdx,
      monthName: MONTH_NAMES[mIdx],
      dayNum: dNum,
      dateLabel: label,
      timestamp: dObj.getTime(),
    };
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const mIdx = parsed.getMonth();
    const dNum = parsed.getDate();
    return {
      year: String(parsed.getFullYear()),
      monthIndex: mIdx,
      monthName: MONTH_NAMES[mIdx],
      dayNum: dNum,
      dateLabel: trimmed,
      timestamp: parsed.getTime(),
    };
  }
  return { year: "Undated", monthIndex: -1, monthName: "Undated", dayNum: -1, dateLabel: trimmed, timestamp: 0 };
}

/** Extracts the signed numeric amount from an ExpenseRecord. */
export function getNumericAmount(item: ExpenseRecord): number {
  if (item.numericAmount != null && Number.isFinite(item.numericAmount)) {
    return normalizeZero(item.numericAmount);
  }
  const cleaned = String(item.amount || "").replace(/[$,\s]/g, "");
  const match = /-?(?:\d+(?:\.\d+)?|\.\d+)/.exec(cleaned);
  const parsed = match ? parseFloat(match[0]) : 0;
  return Number.isFinite(parsed) ? normalizeZero(parsed) : 0;
}

/** Formats currency without unnecessary decimals on whole amounts, supporting negatives cleanly. */
export function formatCompactCurrency(val: number): string {
  const clean = normalizeZero(Number.isFinite(val) ? val : 0);
  const abs = Math.abs(clean);
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  const numStr = isWhole
    ? Math.round(abs).toLocaleString("en-US")
    : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return clean < 0 ? `-$${numStr}` : `$${numStr}`;
}

/** Formats total currency consistently with two decimal places, supporting negatives cleanly. */
export function formatTotalCurrency(total: number): string {
  const clean = normalizeZero(Number.isFinite(total) ? total : 0);
  const numStr = Math.abs(clean).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return clean < 0 ? `-$${numStr}` : `$${numStr}`;
}

/** Computes the next sequential REC-### identifier across existing expense records. */
export function getNextRecordId(records: ExpenseRecord[]): string {
  let maxNum = 0;
  for (const rec of records) {
    const m = /^REC-(\d+)$/i.exec(String(rec.recordId || "").trim());
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `REC-${String(maxNum + 1).padStart(3, "0")}`;
}

/** Returns today's formatted date label matching seed expense rows. */
export function getTodayFormattedDate(): string {
  return new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

/** Returns formatted date + time label matching date column formatting (e.g. "Dec 08, 2026, 12:35 PM"). */
export function formatArchivedTimestamp(date: Date = new Date()): string {
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const datePart = validDate.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
  const timePart = validDate.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${datePart}, ${timePart}`;
}

/** Normalizes user-entered expense amount text (including negative and zero) into currency & numeric values. */
export function normalizeExpenseAmount(
  raw: string,
  fallbackAmount = "$0.00",
  fallbackNum = 0
): { amount: string; numericAmount: number } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { amount: fallbackAmount, numericAmount: fallbackNum };
  }
  const cleanNumeric = trimmed.replace(/[$,\s]/g, "");
  if (/^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(cleanNumeric)) {
    const parsed = normalizeZero(parseFloat(cleanNumeric));
    const formatted = parsed < 0 ? `-$${Math.abs(parsed).toFixed(2)}` : `$${parsed.toFixed(2)}`;
    return { amount: formatted, numericAmount: parsed };
  }
  const partialMatch = /-?(?:\d+(?:\.\d+)?|\.\d+)/.exec(cleanNumeric);
  const partialNum = partialMatch ? normalizeZero(parseFloat(partialMatch[0])) : fallbackNum;
  return {
    amount: trimmed.startsWith("$") || trimmed.startsWith("-$") ? trimmed : `$${trimmed}`,
    numericAmount: Number.isFinite(partialNum) ? partialNum : fallbackNum,
  };
}
