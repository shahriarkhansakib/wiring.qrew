import type { ExpenseRecord } from "@/lib/types";
import { sortRecords } from "./filtering";
import {
  formatCompactCurrency,
  getNumericAmount,
  isEmptyValue,
  normalizeZero,
  parseExpenseDateParts,
} from "./records";
import type { ColKey, DateDepth, DayGroupNode, GroupByKey, HierarchyGroupNode, MonthGroupNode } from "./types";

export type { TableFilterCriteria } from "./filtering";
export { applyFiltersAndSortToHierarchy, filterRecords, sortRecords } from "./filtering";
export {
  formatArchivedTimestamp,
  formatCompactCurrency,
  formatTotalCurrency,
  getNextRecordId,
  getNumericAmount,
  getTodayFormattedDate,
  isEmptyValue,
  normalizeExpenseAmount,
  parseExpenseDateParts,
} from "./records";

/** Computes minimum and maximum numeric amounts across visible records. */
export function getAmountExtent(rows: ExpenseRecord[]): { minAmt: number; maxAmt: number } {
  if (rows.length === 0) return { minAmt: 0, maxAmt: 0 };
  const amounts = rows.map(getNumericAmount);
  return {
    minAmt: Math.min(...amounts),
    maxAmt: Math.max(...amounts),
  };
}

/** Rounds, deduplicates, and sorts finite split points across (-Infinity, +Infinity). */
export function sanitizeSplitPoints(points: number[]): number[] {
  const valid = points
    .map((n) => normalizeZero(Math.round(Number(n) * 100) / 100))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const deduped: number[] = [];
  for (const val of valid) {
    if (deduped.length === 0 || Math.abs(val - deduped[deduped.length - 1]) >= 0.01) {
      deduped.push(val);
    }
  }
  return deduped;
}

/** Groups records into continuous open-ended Amount range buckets spanning (-Infinity, +Infinity). */
export function buildAmountSplitBuckets(
  rows: ExpenseRecord[],
  splitPoints: number[],
  amtDir: "asc" | "desc"
): HierarchyGroupNode[] {
  const splits = sanitizeSplitPoints(splitPoints);
  if (rows.length === 0 && splits.length === 0) return [];

  const sortByAmount = (arr: ExpenseRecord[]) =>
    [...arr].sort((a, b) => {
      const diff = getNumericAmount(a) - getNumericAmount(b);
      return amtDir === "desc" ? -diff : diff;
    });

  if (splits.length === 0) {
    const matched = sortByAmount(rows);
    return [
      {
        key: "grp::amount::all",
        label: "All amounts",
        recordCount: matched.length,
        totalAmount: matched.reduce((acc, r) => acc + getNumericAmount(r), 0),
        items: matched,
      },
    ];
  }

  const result: HierarchyGroupNode[] = [];
  const bucketCount = splits.length + 1;
  for (let i = 0; i < bucketCount; i++) {
    const isFirst = i === 0;
    const isLast = i === bucketCount - 1;
    const lower = isFirst ? -Infinity : splits[i - 1];
    const upper = isLast ? Infinity : splits[i];

    const matched = sortByAmount(
      rows.filter((item) => {
        const amt = getNumericAmount(item);
        return amt >= lower && amt < upper;
      })
    );

    const label = isFirst
      ? `Below ${formatCompactCurrency(upper)}`
      : isLast
      ? `${formatCompactCurrency(lower)} and above`
      : `${formatCompactCurrency(lower)} – Below ${formatCompactCurrency(upper)}`;

    const lowerKey = isFirst ? "-inf" : String(lower);
    const upperKey = isLast ? "+inf" : String(upper);

    result.push({
      key: `grp::amount::split::${i}::${lowerKey}::${upperKey}`,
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
    const sortByDateTime = (arr: Array<{ item: ExpenseRecord; timestamp: number }>) => {
      const items = arr.map((entry) => entry.item);
      if (sortConfig && sortConfig.col !== "date") {
        return sortRecords(items, sortConfig);
      }
      return [...arr]
        .sort((a, b) => (dateDir === "desc" ? b.timestamp - a.timestamp : a.timestamp - b.timestamp))
        .map((entry) => entry.item);
    };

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
              subDays: Array.from(m.days.values())
                .sort((a, b) => {
                  if (a.dayNum < 0) return 1;
                  if (b.dayNum < 0) return -1;
                  if (dateDir === "desc") {
                    return b.dayNum !== a.dayNum ? b.dayNum - a.dayNum : b.timestamp - a.timestamp;
                  }
                  return a.dayNum !== b.dayNum ? a.dayNum - b.dayNum : a.timestamp - b.timestamp;
                })
                .map((d) => ({
                  ...d,
                  items: sortConfig ? sortRecords(d.items, sortConfig) : d.items,
                })),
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
    const buckets = buildAmountSplitBuckets(rows, amountSplitPoints, amtDir);
    if (sortConfig && sortConfig.col !== "amount") {
      return buckets.map((b) => ({ ...b, items: sortRecords(b.items || [], sortConfig) }));
    }
    return buckets;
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
      items: sortRecords(entry.items, sortConfig),
    }));
}
