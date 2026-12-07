import { describe, expect, it } from "vitest";
import type { ExpenseRecord } from "@/lib/types";
import {
  buildAmountSplitBuckets,
  buildGroupedHierarchy,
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

    it("builds continuous amount buckets from point-line splits", () => {
      const buckets = buildAmountSplitBuckets(SAMPLE_RECORDS, [300, 600], "asc");
      expect(buckets).toHaveLength(3);
      expect(buckets.map((b) => b.label)).toEqual(["$100 – $300", "> $300 – $600", "> $600 – $1,000"]);
      expect(buckets.map((b) => b.recordCount)).toEqual([2, 1, 1]);

      const descBuckets = buildAmountSplitBuckets(SAMPLE_RECORDS, [300, 600], "desc");
      expect(descBuckets[0].label).toBe("> $600 – $1,000");
    });

    it("orders missing values last inside categorical groups", () => {
      const grouped = buildGroupedHierarchy(SAMPLE_RECORDS, "spentBy", null, [], "date");
      expect(grouped.map((g) => g.label)).toEqual(["Fahim", "Sakib", "(Empty)"]);
    });

    it("computes sequential REC IDs and normalized amounts", () => {
      expect(getNextRecordId(SAMPLE_RECORDS)).toBe("REC-005");
      expect(normalizeExpenseAmount("250.5")).toEqual({ amount: "$250.50", numericAmount: 250.5 });
      expect(formatCompactCurrency(1000)).toBe("$1,000");
      expect(formatCompactCurrency(12.5)).toBe("$12.50");
    });
  });

  describe("edge cases", () => {
    it("deduplicates and clamps split points inside min and max extent", () => {
      const { minAmt, maxAmt } = getAmountExtent(SAMPLE_RECORDS);
      expect(minAmt).toBe(100);
      expect(maxAmt).toBe(1000);
      expect(sanitizeSplitPoints([50, 100, 300, 300, 1000, 1200], minAmt, maxAmt)).toEqual([300]);
    });

    it("keeps single-folder output when all records have identical amounts or empty split points", () => {
      const sameAmount = [SAMPLE_RECORDS[0], { ...SAMPLE_RECORDS[0], id: "exp_same" }];
      const buckets = buildAmountSplitBuckets(sameAmount, [200], "asc");
      expect(buckets).toHaveLength(1);
      expect(buckets[0].label).toBe("$100");
      expect(buckets[0].recordCount).toBe(2);
    });
  });

  describe("error cases", () => {
    it("handles empty datasets, placeholder values, and invalid amounts safely", () => {
      expect(buildGroupedHierarchy([], "date", null, [], "date")).toEqual([]);
      expect(buildAmountSplitBuckets([], [200], "asc")).toEqual([]);
      expect(getAmountExtent([])).toEqual({ minAmt: 0, maxAmt: 0 });
      expect(isEmptyValue("-")).toBe(true);
      expect(isEmptyValue("N/A")).toBe(true);
      expect(isEmptyValue("Sakib")).toBe(false);
      expect(normalizeExpenseAmount("", "$99.00", 99)).toEqual({ amount: "$99.00", numericAmount: 99 });
      expect(normalizeExpenseAmount("not-a-number", "$10.00", 10)).toEqual({
        amount: "$not-a-number",
        numericAmount: 10,
      });
    });
  });
});
