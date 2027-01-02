import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  ListBalancesQuerySchema,
  ListExpensesQuerySchema,
  ListPaymentsQuerySchema,
  ListRequisitionsQuerySchema,
  ListWalletsQuerySchema,
} from "@/contracts";
import type { ServerTableSpec } from "@/components/ui";
import { EMPTY_SERVER_TABLE, serverTableQuery } from "@/components/ui/use-server-table";
import { officeKeys } from "@/api/query-keys";
import { uuidV7 } from "@/lib/uuid-v7";
import { BALANCE_LIST } from "../finances/client-balance-columns";
import { paymentList } from "../finances/FinancesPaymentsTab";
import { EXPENSE_LIST } from "../financials/office-expense-columns";
import { WALLET_LIST } from "../financials/office-wallet-columns";
import { REQUISITION_LIST } from "../requisitions/office-requisition-columns";

const ID = uuidV7();
const sent = <Q extends { sort: string }>(
  spec: ServerTableSpec<Q>,
  filters: Record<string, string>
) =>
  serverTableQuery(spec, {
    ...EMPTY_SERVER_TABLE,
    filters: Object.fromEntries(
      Object.entries(filters).map(([key, value]) => [key, { value, label: value }])
    ),
  });

const SORTS: [string, ServerTableSpec<{ sort: string }>, z.ZodType][] = [
  ["expenses", EXPENSE_LIST, ListExpensesQuerySchema],
  ["requisitions", REQUISITION_LIST, ListRequisitionsQuerySchema],
  ["wallets", WALLET_LIST, ListWalletsQuerySchema],
  ["payments", paymentList(true), ListPaymentsQuerySchema],
  ["balances", BALANCE_LIST, ListBalancesQuerySchema],
] as unknown as [string, ServerTableSpec<{ sort: string }>, z.ZodType][];

describe("what the office lists send to Qrew", () => {
  describe("happy paths", () => {
    it.each(SORTS)("%s: every sortable column is a sort the contract accepts", (_, spec, schema) => {
      for (const key of Object.keys(spec.sort)) {
        const sort = { key, direction: "desc" } as const;
        const query = serverTableQuery(spec, { ...EMPTY_SERVER_TABLE, sort });
        expect(schema.parse(query)).toMatchObject({ sort: spec.sort[key], order: "desc" });
      }
    });

    it("expenses: each clicked value becomes its own parameter", () => {
      const query = sent(EXPENSE_LIST, {
        categoryName: ID,
        fileId: ID,
        clientId: ID,
        spentOn: "2026-12-01",
        amountMinor: "2500",
        status: "voided",
      });
      expect(ListExpensesQuerySchema.parse(query)).toMatchObject({
        categoryId: ID,
        fileId: ID,
        clientId: ID,
        from: "2026-12-01",
        to: "2026-12-01",
        minAmountMinor: 2500,
        maxAmountMinor: 2500,
        status: "voided",
      });
    });

    it("requisitions: the requester filters by their wallet", () => {
      const query = sent(REQUISITION_LIST, { requestedBy: ID, status: "pending" });
      expect(ListRequisitionsQuerySchema.parse(query)).toMatchObject({
        walletId: ID,
        status: "pending",
      });
    });

    it("payments: method and status", () => {
      expect(sent(paymentList(true), { methodName: ID, status: "voided" })).toMatchObject({
        methodId: ID,
        status: "voided",
      });
    });
  });

  describe("edge cases", () => {
    it("payments: no sorting by amount over several currencies, back to the payment date", () => {
      const sort = { key: "amountMinor", direction: "asc" } as const;
      expect(serverTableQuery(paymentList(false), { ...EMPTY_SERVER_TABLE, sort })).toMatchObject({
        sort: "paidOn",
        order: "desc",
      });
    });

    it("balances: the highest first when nobody chose an order", () => {
      expect(serverTableQuery(BALANCE_LIST, EMPTY_SERVER_TABLE)).toMatchObject({
        sort: "balance",
        order: "desc",
      });
    });
  });

  describe("error cases", () => {
    it("never lets a slow old answer replace a newer one", async () => {
      const client = new QueryClient();
      const answer: Record<string, (rows: string) => void> = {};
      const options = (search: string) => ({
        queryKey: officeKeys.wallets.list(
          "tenant",
          "office",
          serverTableQuery(WALLET_LIST, { ...EMPTY_SERVER_TABLE, search })
        ),
        queryFn: () => new Promise<string>((resolve) => (answer[search] = resolve)),
      });
      const observer = new QueryObserver(client, options("po"));
      const stop = observer.subscribe(() => {});
      observer.setOptions(options("port"));
      answer.port("new rows");
      await new Promise((resolve) => setTimeout(resolve, 0));
      answer.po("old rows");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(observer.getCurrentResult().data).toBe("new rows");
      stop();
    });

    it("ignores a filter and a sort of a column the endpoint doesn't know", () => {
      const sort = { key: "description", direction: "asc" } as const;
      const filters = { description: { value: "x", label: "x" } };
      expect(serverTableQuery(EXPENSE_LIST, { ...EMPTY_SERVER_TABLE, sort, filters })).toEqual({
        page: 1,
      });
    });
  });
});
