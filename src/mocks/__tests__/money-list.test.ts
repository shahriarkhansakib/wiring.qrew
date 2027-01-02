import { describe, expect, it } from "vitest";
import { applyMoneyListQuery } from "../money-list";

interface Row {
  id: string;
  createdAt: string;
  number: string;
  amountMinor: number;
  client: string | null;
}

const row = (id: string, amountMinor: number, client: string | null, createdAt: string): Row => ({
  id,
  amountMinor,
  client,
  createdAt,
  number: `EXP-${id}`,
});
const rows = [
  row("a", 300, "Apex Shipping", "2026-12-01T10:00:00.000Z"),
  row("b", 900, "বাংলা লাইনস", "2026-12-02T10:00:00.000Z"),
  row("c", 300, null, "2026-12-02T19:00:00.000Z"),
];
type Sort = "created" | "amount";
const run = (query: Partial<Parameters<typeof applyMoneyListQuery<Row, Sort>>[1]>) =>
  applyMoneyListQuery<Row, Sort>(
    rows,
    { sort: "created", order: "desc", ...query },
    {
      amount: (r) => r.amountMinor,
      searchIn: (r) => [r.number, r.client],
      sortBy: { amount: (r) => r.amountMinor },
    }
  )
    .map((r) => r.id)
    .join("");

describe("applyMoneyListQuery", () => {
  describe("happy paths", () => {
    it("puts the largest amount first, or the newest by default", () => {
      expect(run({ sort: "amount" })).toBe("bca");
      expect(run({})).toBe("cba");
    });

    it("searches every given field, in any case", () => {
      expect(run({ search: "apex" })).toBe("a");
      expect(run({ search: "বাংলা" })).toBe("b");
      expect(run({ search: "exp-" })).toBe("cba");
    });
  });

  describe("edge cases", () => {
    it("orders equal amounts by id, in the same direction", () => {
      expect(run({ sort: "amount", order: "asc" })).toBe("acb");
    });

    it("includes both ends of an amount range", () => {
      expect(run({ minAmountMinor: 300, maxAmountMinor: 300 })).toBe("ca");
      expect(run({ minBalanceMinor: 301 })).toBe("b");
    });

    it("reads creation dates in office time: 19:00 UTC is the next day in Dhaka", () => {
      expect(run({ createdFrom: "2026-12-03" })).toBe("c");
      expect(run({ createdTo: "2026-12-02" })).toBe("ba");
    });
  });

  describe("error cases", () => {
    it("returns nothing when nothing matches, and leaves the source list alone", () => {
      expect(run({ search: "100%" })).toBe("");
      run({ sort: "amount" });
      expect(rows.map((r) => r.id).join("")).toBe("abc");
    });
  });
});
