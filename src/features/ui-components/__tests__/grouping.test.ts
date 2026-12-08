import { describe, expect, it } from "vitest";
import type { ExpenseRecord } from "@/lib/types";
import {
  applyFiltersAndSortToHierarchy,
  buildAmountSplitBuckets,
  buildGroupedHierarchy,
  formatArchivedTimestamp,
  formatCompactCurrency,
  getAmountExtent,
  getNextRecordId,
  isEmptyValue,
  normalizeExpenseAmount,
  sanitizeSplitPoints,
} from "../table/grouping";

const SAMPLE_RECORDS: ExpenseRecord[] = [
  {
    id: "exp_1",
    recordId: "REC-001",
    spentBy: "Sakib",
    category: "Office",
    amount: "$100.00",
    numericAmount: 100,
    date: "Nov 14, 2026",
    file: "Alpha",
    description: "Paper",
    archived: false,
  },
  {
    id: "exp_2",
    recordId: "REC-002",
    spentBy: "Fahim",
    category: "MMD",
    amount: "$450.00",
    numericAmount: 450,
    date: "Nov 21, 2026",
    file: "Beta",
    description: "Server",
    archived: false,
  },
  {
    id: "exp_3",
    recordId: "REC-003",
    spentBy: "Sakib",
    category: "Levy Fund",
    amount: "$1,000.00",
    numericAmount: 1000,
    date: "Oct 05, 2026",
    file: "Alpha",
    description: "Annual",
    archived: false,
  },
  {
    id: "exp_4",
    recordId: "REC-004",
    spentBy: "-",
    category: "Office",
    amount: "$300.00",
    numericAmount: 300,
    date: "Nov 21, 2026",
    file: "Gamma",
    description: "-",
    archived: false,
  },
];

describe("UI Components Table grouping and formatting helpers", () => {
  describe("happy paths", () => {
    it("groups date records across year, month, and date depths", () => {
      const dateTree = buildGroupedHierarchy(SAMPLE_RECORDS, "date", { col: "date", dir: "asc" }, [], "date");
      expect(dateTree).toHaveLength(1);
      expect(dateTree[0].label).toBe("2026");
      expect(dateTree[0].subGroups).toHaveLength(2);
      expect(dateTree[0].subGroups?.[0].label).toBe("October");
      expect(dateTree[0].subGroups?.[1].label).toBe("November");
      expect(dateTree[0].subGroups?.[1].subDays).toHaveLength(2);

      const monthTree = buildGroupedHierarchy(SAMPLE_RECORDS, "date", { col: "date", dir: "asc" }, [], "month");
      expect(monthTree[0].subGroups?.[1].subDays).toBeUndefined();
      expect(monthTree[0].subGroups?.[1].items).toHaveLength(3);

      const yearTree = buildGroupedHierarchy(SAMPLE_RECORDS, "date", { col: "date", dir: "asc" }, [], "year");
      expect(yearTree[0].subGroups).toBeUndefined();
      expect(yearTree[0].items).toHaveLength(4);
    });

    it("builds continuous open-ended amount buckets from minus infinity to plus infinity", () => {
      const buckets = buildAmountSplitBuckets(SAMPLE_RECORDS, [300, 600], "asc");
      expect(buckets).toHaveLength(3);
      expect(buckets.map((b) => b.label)).toEqual(["Below $300", "$300 – Below $600", "$600 and above"]);
      expect(buckets.map((b) => b.recordCount)).toEqual([1, 2, 1]);
      expect(buckets[0].items?.map((r) => r.id)).toEqual(["exp_1"]);
      expect(buckets[1].items?.map((r) => r.id)).toEqual(["exp_4", "exp_2"]);
      expect(buckets[2].items?.map((r) => r.id)).toEqual(["exp_3"]);

      const assignedIds = buckets.flatMap((b) => (b.items || []).map((r) => r.id));
      expect(assignedIds).toHaveLength(SAMPLE_RECORDS.length);
      expect(new Set(assignedIds).size).toBe(SAMPLE_RECORDS.length);

      const descBuckets = buildAmountSplitBuckets(SAMPLE_RECORDS, [300, 600], "desc");
      expect(descBuckets.map((b) => b.label)).toEqual(["$600 and above", "$300 – Below $600", "Below $300"]);
    });

    it("covers negative, zero, and positive amounts across open-ended ranges", () => {
      const signedRecords: ExpenseRecord[] = [
        { ...SAMPLE_RECORDS[0], id: "neg_1", amount: "-$150.00", numericAmount: -150 },
        { ...SAMPLE_RECORDS[1], id: "zero_1", amount: "$0.00", numericAmount: 0 },
        { ...SAMPLE_RECORDS[2], id: "pos_1", amount: "$250.00", numericAmount: 250 },
        { ...SAMPLE_RECORDS[3], id: "pos_2", amount: "$1,200.00", numericAmount: 1200 },
      ];
      const buckets = buildAmountSplitBuckets(signedRecords, [-100, 0, 500], "asc");
      expect(buckets.map((b) => b.label)).toEqual([
        "Below -$100",
        "-$100 – Below $0",
        "$0 – Below $500",
        "$500 and above",
      ]);
      expect(buckets[0].items?.map((r) => r.id)).toEqual(["neg_1"]);
      expect(buckets[1].items?.map((r) => r.id)).toEqual([]);
      expect(buckets[2].items?.map((r) => r.id)).toEqual(["zero_1", "pos_1"]);
      expect(buckets[3].items?.map((r) => r.id)).toEqual(["pos_2"]);

      const assignedIds = buckets.flatMap((b) => (b.items || []).map((r) => r.id));
      expect(assignedIds).toHaveLength(signedRecords.length);
      expect(new Set(assignedIds).size).toBe(signedRecords.length);
    });

    it("filters and sorts records inside groups while keeping all group branches intact", () => {
      const hierarchy = buildGroupedHierarchy(SAMPLE_RECORDS, "date", null, [], "date");
      const filtered = applyFiltersAndSortToHierarchy(
        hierarchy,
        {
          activeCellFilters: {
            recordId: null,
            spentBy: null,
            category: null,
            amount: null,
            date: null,
            archivedAt: null,
            file: null,
          },
          columnFilters: {
            recordId: "",
            spentBy: "Sakib",
            category: "",
            amount: "",
            date: "",
            archivedAt: "",
            file: "",
          },
          emptyFilters: {
            recordId: false,
            spentBy: false,
            category: false,
            amount: false,
            date: false,
            archivedAt: false,
            file: false,
          },
          searchQuery: "",
        },
        { col: "amount", dir: "desc" }
      );

      expect(filtered).toHaveLength(1);
      expect(filtered[0].recordCount).toBe(2);
      expect(filtered[0].subGroups).toHaveLength(2);
      expect(filtered[0].subGroups?.[0].recordCount).toBe(1);
      expect(filtered[0].subGroups?.[1].subDays).toHaveLength(2);
      expect(filtered[0].subGroups?.[1].subDays?.[0].recordCount).toBe(1);
      expect(filtered[0].subGroups?.[1].subDays?.[1].recordCount).toBe(0);
    });

    it("orders missing values last inside categorical groups", () => {
      const grouped = buildGroupedHierarchy(SAMPLE_RECORDS, "spentBy", null, [], "date");
      expect(grouped.map((g) => g.label)).toEqual(["Fahim", "Sakib", "(Empty)"]);
    });

    it("computes sequential REC IDs, signed amounts, and archived timestamps", () => {
      expect(getNextRecordId(SAMPLE_RECORDS)).toBe("REC-005");
      expect(normalizeExpenseAmount("250.5")).toEqual({ amount: "$250.50", numericAmount: 250.5 });
      expect(normalizeExpenseAmount("-75")).toEqual({ amount: "-$75.00", numericAmount: -75 });
      expect(normalizeExpenseAmount("0")).toEqual({ amount: "$0.00", numericAmount: 0 });
      expect(formatCompactCurrency(-150)).toBe("-$150");
      expect(formatCompactCurrency(0)).toBe("$0");
      expect(formatCompactCurrency(1000)).toBe("$1,000");
      expect(formatCompactCurrency(12.5)).toBe("$12.50");
      expect(formatArchivedTimestamp(new Date(2026, 11, 8, 13, 5))).toMatch(
        /^[A-Z][a-z]{2} \d{2}, \d{4}, \d{2}:\d{2} (AM|PM)$/
      );
    });
  });

  describe("edge cases", () => {
    it("deduplicates and sorts split points across the full negative-to-positive number line", () => {
      const { minAmt, maxAmt } = getAmountExtent(SAMPLE_RECORDS);
      expect(minAmt).toBe(100);
      expect(maxAmt).toBe(1000);
      expect(sanitizeSplitPoints([-250, 0, 300, 300, 1000, 1200])).toEqual([-250, 0, 300, 1000, 1200]);
    });

    it("places exact boundary amounts cleanly without gaps or overlaps, plus open ends", () => {
      const boundaryRecords: ExpenseRecord[] = [
        { ...SAMPLE_RECORDS[0], id: "below_end", amount: "-$500.00", numericAmount: -500 },
        { ...SAMPLE_RECORDS[0], id: "at_zero", amount: "$0.00", numericAmount: 0 },
        { ...SAMPLE_RECORDS[0], id: "at_upper", amount: "$500.00", numericAmount: 500 },
        { ...SAMPLE_RECORDS[0], id: "above_end", amount: "$99,999.00", numericAmount: 99999 },
      ];
      const buckets = buildAmountSplitBuckets(boundaryRecords, [0, 500], "asc");
      expect(buckets.map((b) => b.label)).toEqual(["Below $0", "$0 – Below $500", "$500 and above"]);
      expect(buckets[0].items?.map((r) => r.id)).toEqual(["below_end"]);
      expect(buckets[1].items?.map((r) => r.id)).toEqual(["at_zero"]);
      expect(buckets[2].items?.map((r) => r.id)).toEqual(["at_upper", "above_end"]);

      const allCombined = buildAmountSplitBuckets(boundaryRecords, [], "asc");
      expect(allCombined).toHaveLength(1);
      expect(allCombined[0].label).toBe("All amounts");
      expect(allCombined[0].recordCount).toBe(4);
    });
  });

  describe("error cases", () => {
    it("handles empty datasets, non-finite splits, placeholders, and invalid amounts safely", () => {
      expect(buildGroupedHierarchy([], "date", null, [], "date")).toEqual([]);
      expect(buildAmountSplitBuckets([], [], "asc")).toEqual([]);
      expect(buildAmountSplitBuckets([], [200], "asc").map((b) => b.recordCount)).toEqual([0, 0]);
      expect(sanitizeSplitPoints([NaN, Infinity, -Infinity])).toEqual([]);
      expect(getAmountExtent([])).toEqual({ minAmt: 0, maxAmt: 0 });
      expect(isEmptyValue("-")).toBe(true);
      expect(isEmptyValue("N/A")).toBe(true);
      expect(isEmptyValue("Sakib")).toBe(false);
      expect(normalizeExpenseAmount("", "$99.00", 99)).toEqual({ amount: "$99.00", numericAmount: 99 });
      expect(normalizeExpenseAmount("not-a-number", "$10.00", 10)).toEqual({
        amount: "$not-a-number",
        numericAmount: 10,
      });
      expect(formatArchivedTimestamp(new Date("invalid"))).toMatch(
        /^[A-Z][a-z]{2} \d{2}, \d{4}, \d{2}:\d{2} (AM|PM)$/
      );
    });
  });
});
