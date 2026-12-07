import type { ExpenseRecord } from "@/lib/types";
import {
  MONTH_NAMES,
  type ColKey,
  type DateDepth,
  type DayGroupNode,
  type GroupByKey,
  type HierarchyGroupNode,
  type MonthGroupNode,
} from "./types";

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

/** Extracts the numeric amount from an ExpenseRecord. */
export function getNumericAmount(item: ExpenseRecord): number {
  if (item.numericAmount != null && !Number.isNaN(item.numericAmount)) return item.numericAmount;
  return parseFloat(String(item.amount || "").replace(/[^0-9.]/g, "")) || 0;
}

/** Formats currency without unnecessary decimals on whole amounts. */
export function formatCompactCurrency(val: number): string {
  const isWhole = Math.abs(val - Math.round(val)) < 0.005;
  return isWhole
    ? `$${Math.round(val).toLocaleString("en-US")}`
    : `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Formats total currency consistently with two decimal places. */
export function formatTotalCurrency(total: number): string {
  return `$${total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Computes minimum and maximum numeric amounts across visible records. */
export function getAmountExtent(rows: ExpenseRecord[]): { minAmt: number; maxAmt: number } {
  if (rows.length === 0) return { minAmt: 0, maxAmt: 0 };
  const amounts = rows.map(getNumericAmount);
  return {
    minAmt: Math.min(...amounts),
    maxAmt: Math.max(...amounts),
  };
}

/** Filters, rounds, deduplicates, and sorts split points strictly within [minAmt, maxAmt]. */
export function sanitizeSplitPoints(points: number[], minAmt: number, maxAmt: number): number[] {
  if (maxAmt <= minAmt + 0.01) return [];
  const valid = points
    .map((n) => Math.round(Number(n) * 100) / 100)
    .filter((n) => Number.isFinite(n) && n > minAmt + 0.001 && n < maxAmt - 0.001)
    .sort((a, b) => a - b);
  const deduped: number[] = [];
  for (const val of valid) {
    if (deduped.length === 0 || Math.abs(val - deduped[deduped.length - 1]) >= 0.01) {
      deduped.push(val);
    }
  }
  return deduped;
}

/** Groups records into continuous non-overlapping Amount range buckets from user split points. */
export function buildAmountSplitBuckets(
  rows: ExpenseRecord[],
  splitPoints: number[],
  amtDir: "asc" | "desc"
): HierarchyGroupNode[] {
  if (rows.length === 0) return [];
  const { minAmt, maxAmt } = getAmountExtent(rows);
  const splits = sanitizeSplitPoints(splitPoints, minAmt, maxAmt);
  const bounds = [minAmt, ...splits, maxAmt];

  const sortByAmount = (arr: ExpenseRecord[]) =>
    [...arr].sort((a, b) => {
      const diff = getNumericAmount(a) - getNumericAmount(b);
      return amtDir === "desc" ? -diff : diff;
    });

  const result: HierarchyGroupNode[] = [];
  const intervalCount = bounds.length - 1;
  for (let i = 0; i < intervalCount; i++) {
    const start = bounds[i];
    const end = bounds[i + 1];
    const isFirst = i === 0;
    const isLast = i === intervalCount - 1;

    const matched = sortByAmount(
      rows.filter((item) => {
        const amt = getNumericAmount(item);
        if (isFirst && isLast) return true;
        if (isFirst) return amt <= end + 1e-6;
        if (isLast) return amt > start + 1e-6;
        return amt > start + 1e-6 && amt <= end + 1e-6;
      })
    );

    const label =
      isFirst && isLast && Math.abs(maxAmt - minAmt) < 0.005
        ? formatCompactCurrency(minAmt)
        : isFirst
        ? `${formatCompactCurrency(minAmt)} – ${formatCompactCurrency(end)}`
        : `> ${formatCompactCurrency(start)} – ${formatCompactCurrency(end)}`;

    result.push({
      key: `grp::amount::split::${i}::${start}::${end}`,
      label,
      recordCount: matched.length,
      totalAmount: matched.reduce((acc, r) => acc + getNumericAmount(r), 0),
      items: matched,
    });
  }

  return amtDir === "desc" ? result.reverse() : result;
}

/** Builds hierarchical grouping nodes for Tree and Folder views across Date depth or categorical keys. */
export function buildGroupedHierarchy(
  rows: ExpenseRecord[],
  groupBy: GroupByKey,
  sortConfig: { col: ColKey; dir: "asc" | "desc" } | null,
  amountSplitPoints: number[],
  dateMaxDepth: DateDepth
): HierarchyGroupNode[] {
  if (groupBy === "date") {
    const dateDir: "asc" | "desc" = sortConfig?.col === "date" ? sortConfig.dir : "asc";
    const sortByDateTime = (arr: Array<{ item: ExpenseRecord; timestamp: number }>) =>
      [...arr]
        .sort((a, b) => (dateDir === "desc" ? b.timestamp - a.timestamp : a.timestamp - b.timestamp))
        .map((entry) => entry.item);

    const yearMap = new Map<
      string,
      {
        yearLabel: string;
        totalAmount: number;
        recordCount: number;
        rawItems: Array<{ item: ExpenseRecord; timestamp: number }>;
        months: Map<
          string,
          {
            key: string;
            label: string;
            monthIndex: number;
            recordCount: number;
            totalAmount: number;
            rawItems: Array<{ item: ExpenseRecord; timestamp: number }>;
            days: Map<string, DayGroupNode>;
          }
        >;
      }
    >();

    for (const item of rows) {
      const { year, monthIndex, monthName, dayNum, dateLabel, timestamp } = parseExpenseDateParts(item.date);
      const amt = getNumericAmount(item);

      let yearEntry = yearMap.get(year);
      if (!yearEntry) {
        yearEntry = { yearLabel: year, totalAmount: 0, recordCount: 0, rawItems: [], months: new Map() };
        yearMap.set(year, yearEntry);
      }
      yearEntry.totalAmount += amt;
      yearEntry.recordCount += 1;
      yearEntry.rawItems.push({ item, timestamp });

      const monthKey = monthIndex >= 0 ? `${year}::${String(monthIndex).padStart(2, "0")}` : `${year}::undated`;
      let monthEntry = yearEntry.months.get(monthKey);
      if (!monthEntry) {
        monthEntry = {
          key: `month::${monthKey}`,
          label: monthName,
          monthIndex,
          recordCount: 0,
          totalAmount: 0,
          rawItems: [],
          days: new Map(),
        };
        yearEntry.months.set(monthKey, monthEntry);
      }
      monthEntry.recordCount += 1;
      monthEntry.totalAmount += amt;
      monthEntry.rawItems.push({ item, timestamp });

      const dayKey = dayNum >= 0 ? `${monthKey}::${String(dayNum).padStart(2, "0")}` : `${monthKey}::${dateLabel}`;
      let dayEntry = monthEntry.days.get(dayKey);
      if (!dayEntry) {
        dayEntry = {
          key: `day::${dayKey}`,
          label: dateLabel,
          dayNum,
          timestamp,
          recordCount: 0,
          totalAmount: 0,
          items: [],
        };
        monthEntry.days.set(dayKey, dayEntry);
      }
      dayEntry.items.push(item);
      dayEntry.recordCount += 1;
      dayEntry.totalAmount += amt;
    }

    return Array.from(yearMap.entries())
      .sort(([yA], [yB]) => {
        if (yA === "Undated") return 1;
        if (yB === "Undated") return -1;
        return sortConfig?.col === "date" && dateDir === "asc"
          ? parseInt(yA, 10) - parseInt(yB, 10)
          : parseInt(yB, 10) - parseInt(yA, 10);
      })
      .map(([yearKey, entry]) => {
        if (dateMaxDepth === "year") {
          return {
            key: `year::${yearKey}`,
            label: entry.yearLabel,
            recordCount: entry.recordCount,
            totalAmount: entry.totalAmount,
            items: sortByDateTime(entry.rawItems),
          };
        }

        const subGroups: MonthGroupNode[] = Array.from(entry.months.values())
          .sort((a, b) => {
            if (a.monthIndex < 0) return 1;
            if (b.monthIndex < 0) return -1;
            return dateDir === "desc" ? b.monthIndex - a.monthIndex : a.monthIndex - b.monthIndex;
          })
          .map((m) => {
            if (dateMaxDepth === "month") {
              return {
                key: m.key,
                label: m.label,
                monthIndex: m.monthIndex,
                recordCount: m.recordCount,
                totalAmount: m.totalAmount,
                items: sortByDateTime(m.rawItems),
              };
            }
            return {
              key: m.key,
              label: m.label,
              monthIndex: m.monthIndex,
              recordCount: m.recordCount,
              totalAmount: m.totalAmount,
              subDays: Array.from(m.days.values()).sort((a, b) => {
                if (a.dayNum < 0) return 1;
                if (b.dayNum < 0) return -1;
                if (dateDir === "desc") {
                  return b.dayNum !== a.dayNum ? b.dayNum - a.dayNum : b.timestamp - a.timestamp;
                }
                return a.dayNum !== b.dayNum ? a.dayNum - b.dayNum : a.timestamp - b.timestamp;
              }),
            };
          });

        return {
          key: `year::${yearKey}`,
          label: entry.yearLabel,
          recordCount: entry.recordCount,
          totalAmount: entry.totalAmount,
          subGroups,
        };
      });
  }

  if (groupBy === "amount") {
    const amtDir: "asc" | "desc" = sortConfig?.col === "amount" && sortConfig.dir === "desc" ? "desc" : "asc";
    return buildAmountSplitBuckets(rows, amountSplitPoints, amtDir);
  }

  const groupMap = new Map<string, { label: string; isEmpty: boolean; totalAmount: number; items: ExpenseRecord[] }>();
  for (const item of rows) {
    const rawVal = String(item[groupBy] || "").trim();
    const empty = isEmptyValue(rawVal);
    const label = empty ? "(Empty)" : rawVal;
    const key = empty ? "__EMPTY__" : label.toLowerCase();
    let entry = groupMap.get(key);
    if (!entry) {
      entry = { label, isEmpty: empty, totalAmount: 0, items: [] };
      groupMap.set(key, entry);
    }
    entry.totalAmount += getNumericAmount(item);
    entry.items.push(item);
  }

  return Array.from(groupMap.entries())
    .sort(([, a], [, b]) => {
      if (a.isEmpty !== b.isEmpty) return a.isEmpty ? 1 : -1;
      return a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: "base" });
    })
    .map(([, entry]) => ({
      key: `grp::${groupBy}::${entry.label}`,
      label: entry.label,
      recordCount: entry.items.length,
      totalAmount: entry.totalAmount,
      items: entry.items,
    }));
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

/** Normalizes user-entered expense amount text into formatted currency and numeric representation. */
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
  const parsed = parseFloat(trimmed.replace(/[^0-9.]/g, ""));
  if (!Number.isNaN(parsed) && /^\d+(?:\.\d+)?$/.test(cleanNumeric)) {
    return { amount: `$${parsed.toFixed(2)}`, numericAmount: parsed };
  }
  return {
    amount: trimmed.startsWith("$") ? trimmed : `$${trimmed}`,
    numericAmount: !Number.isNaN(parsed) ? parsed : fallbackNum,
  };
}
