import { describe, expect, it } from "vitest";
import { api } from "@/api";
import { SEED_IDS } from "@/lib/seed-ids";
import { setupMockApi } from "./helpers";

const TENANT = SEED_IDS.tenant.sst;
const OFFICE = SEED_IDS.office.chittagong;
const { expenses, expenseCategories, requisitions, wallets } = api.office;

/** 27 expenses, so the largest and the second category are not on the first page. */
async function seedExpenses() {
  const { items } = await expenseCategories.list(TENANT, OFFICE);
  const largest = await expenses.create(TENANT, OFFICE, {
    categoryId: items[1].id,
    amountMinor: 9_000_000,
    description: "Crane hire",
  });
  for (let i = 1; i <= 26; i++) {
    await expenses.create(TENANT, OFFICE, {
      categoryId: items[0].id,
      amountMinor: i * 100,
      description: `Fuel ${i}`,
    });
  }
  return largest;
}

describe("money lists sort, search and filter over the whole list", () => {
  setupMockApi();

  describe("happy paths", () => {
    it("finds the largest expense and a category that are not on the first page", async () => {
      const largest = await seedExpenses();
      const first = await expenses.list(TENANT, OFFICE, { pageSize: 25 });
      expect(first.items.map((e) => e.id)).not.toContain(largest.id);

      const byAmount = { pageSize: 25, sort: "amount", order: "desc" } as const;
      expect((await expenses.list(TENANT, OFFICE, byAmount)).items[0].id).toBe(largest.id);

      const { categoryId } = largest;
      const category = await expenses.list(TENANT, OFFICE, { pageSize: 25, categoryId });
      expect(category.meta.totalItems).toBe(1);
      expect((await expenses.list(TENANT, OFFICE, { search: "CRANE" })).items[0].id).toBe(largest.id);
    });

    it("sorts wallets by balance, and keeps the oldest first by default", async () => {
      const { items } = await wallets.list(TENANT, OFFICE, { sort: "balance", order: "desc" });
      const balances = items.map((w) => w.balanceMinor);
      expect(balances).toEqual([...balances].sort((a, b) => b - a));
      const created = (await wallets.list(TENANT, OFFICE)).items.map((w) => w.id);
      expect(created).toEqual([...created].sort());
    });
  });

  describe("edge cases", () => {
    it("sorts payments by amount or client and finds them by client name", async () => {
      const list = (query: object) => api.finances.listPayments(TENANT, OFFICE, query);
      const byAmount = (await list({ sort: "amount", order: "asc" })).items;
      expect(byAmount.length).toBeGreaterThan(1);
      const amounts = byAmount.map((p) => p.amountMinor);
      expect(amounts).toEqual([...amounts].sort((a, b) => a - b));

      const { items } = await api.finances.listBalances(TENANT, OFFICE);
      const payer = items.find((c) => byAmount.some((p) => p.clientId === c.clientId))!;
      const found = await list({ search: payer.clientName.toUpperCase() });
      expect(found.items.length).toBeGreaterThan(0);
      expect(found.items.every((p) => p.clientId === payer.clientId)).toBe(true);
    });

    it("never repeats or skips an expense between pages when amounts are equal", async () => {
      await seedExpenses();
      const page = (n: number) =>
        expenses.list(TENANT, OFFICE, { page: n, pageSize: 10, sort: "status", order: "asc" });
      const pages = await Promise.all([page(1), page(2), page(3)]);
      const ids = pages.flatMap((p) => p.items.map((e) => e.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toHaveLength(pages[0].meta.totalItems);
    });

    it("combines a status with an amount range on requisitions", async () => {
      const amountMinor = 777;
      await requisitions.create(TENANT, OFFICE, { purpose: "Boat", amountMinor });
      const range = { minAmountMinor: amountMinor, maxAmountMinor: amountMinor };
      const pending = await requisitions.list(TENANT, OFFICE, { ...range, status: "pending" });
      expect(pending.items.map((r) => r.purpose)).toEqual(["Boat"]);
      const rejected = await requisitions.list(TENANT, OFFICE, { ...range, status: "rejected" });
      expect(rejected.items).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("refuses a range that is the wrong way round and an unknown sort", async () => {
      const range = { minAmountMinor: 5, maxAmountMinor: 1 };
      await expect(expenses.list(TENANT, OFFICE, range)).rejects.toMatchObject({ status: 422 });
      const sort = "description" as "amount";
      await expect(expenses.list(TENANT, OFFICE, { sort })).rejects.toMatchObject({ status: 422 });
      await expect(
        api.finances.listPayments(TENANT, OFFICE, { sort: "status" as "amount" })
      ).rejects.toMatchObject({ status: 422 });
    });
  });
});
