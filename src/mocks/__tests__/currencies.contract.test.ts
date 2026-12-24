import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { SEED_IDS } from "@/lib/seed-ids";
import { getCommerceOfficeState } from "../commerce-products-state";
import { setupMockApi } from "./helpers";

const T = SEED_IDS.tenant.sst;
const O = SEED_IDS.office.chittagong;

const refusal = async (call: Promise<unknown>) => {
  const error = await call.then(
    () => null,
    (e: unknown) => e,
  );
  return isApiError(error) ? { status: error.status, code: error.code } : error;
};

/** Money per client and currency, and a currency per template and invoice (Qrew#181). */
describe("currency mock contracts", () => {
  const getDb = setupMockApi();

  const client = (index: number) =>
    getCommerceOfficeState(getDb(), T, O).customers.filter((c) => c.status === "active")[index]!;
  const cash = async () => (await api.finances.listPaymentMethods(T, O)).items[0]!.id;
  const createTemplate = (code: string, currency?: "USD" | "BDT") =>
    api.office.invoiceTemplates.create(T, O, {
      name: code,
      code,
      description: "",
      kind: "general",
      ...(currency ? { currency } : {}),
    });

  describe("happy paths", () => {
    it("keeps a dollar payment out of the taka balance", async () => {
      const { id } = client(0);
      const before = await api.finances.getClientLedger(T, O, id);
      const paid = await api.finances.recordPayment(T, O, id, {
        amountMinor: 10_000,
        currency: "USD",
        paidOn: "2026-01-15",
        methodId: await cash(),
      });
      expect(paid.payment.currency).toBe("USD");
      expect(paid.entry).toMatchObject({ currency: "USD", balanceAfterMinor: -10_000 });

      const taka = await api.finances.getClientLedger(T, O, id);
      expect(taka.currency).toBe("BDT");
      expect(taka.balanceMinor).toBe(before.balanceMinor);
      expect(taka.balances.find((b) => b.currency === "USD")).toMatchObject({
        balanceMinor: -10_000,
        availableCreditMinor: 10_000,
      });
      const dollars = await api.finances.getClientLedger(T, O, id, { currency: "USD" });
      expect(dollars.items.map((e) => e.amountMinor)).toEqual([-10_000]);
    });

    it("reports the summary and the payments per currency, the office's first", async () => {
      await api.finances.recordPayment(T, O, client(0).id, {
        amountMinor: 500,
        currency: "USD",
        paidOn: "2026-01-15",
        methodId: await cash(),
      });
      const summary = await api.finances.getSummary(T, O);
      expect(summary.byCurrency.map((c) => c.currency)).toEqual(["BDT", "USD"]);
      expect(summary.totalOwedMinor).toBe(summary.byCurrency[0]!.totalOwedMinor);

      const payments = await api.finances.listPayments(T, O, { currency: "USD" });
      expect(payments.items.every((p) => p.currency === "USD")).toBe(true);
      expect(payments.totals).toEqual([{ currency: "USD", totalMinor: 500 }]);
    });

    it("bills in the template's currency and charges the client in it", async () => {
      expect((await createTemplate("BDTT")).currency).toBe("BDT");
      const source = (await api.office.invoiceTemplates.list(T, O)).items.find((t) => t.isDefault)!;
      const template = await api.office.invoiceTemplates.create(T, O, {
        name: "Dollar bill",
        code: "USDT",
        description: "",
        kind: "general",
        currency: "USD",
        sourceTemplateId: source.id,
      });
      expect(template).toMatchObject({ currency: "USD", canChangeCurrencyAndType: true });
      const { lockVersion } = template;
      await api.office.invoiceTemplates.publish(T, O, template.id, { lockVersion });

      const { id: clientId } = client(0);
      const draft = await api.invoices.create(T, O, { templateId: template.id, clientId });
      expect([draft.currency, draft.computed?.currency]).toEqual(["USD", "USD"]);
      const issued = await api.invoices.issue(T, O, draft.id, { lockVersion: draft.lockVersion });

      const { balances } = await api.finances.getClientLedger(T, O, clientId);
      expect(balances.find((b) => b.currency === "USD")?.balanceMinor).toBe(issued.totalMinor);
      const after = await api.office.invoiceTemplates.get(T, O, template.id);
      expect(after.canChangeCurrencyAndType).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("lists a client who owes only dollars, with a taka balance of zero", async () => {
      const { id } = client(0);
      const taka = (await api.finances.getClientLedger(T, O, id)).balanceMinor;
      await api.finances.adjustLedger(T, O, id, { amountMinor: -taka, reason: "Settle" });
      await api.finances.adjustLedger(T, O, id, {
        amountMinor: 7_500,
        currency: "USD",
        reason: "Dollar bill",
      });
      const rows = (await api.finances.listBalances(T, O, { filter: "owed", pageSize: 100 })).items;
      expect(rows.find((r) => r.clientId === id)).toMatchObject({
        balanceMinor: 0,
        balances: [{ currency: "USD", balanceMinor: 7_500, availableCreditMinor: 0 }],
      });
      const inTaka = await api.finances.listBalances(T, O, { currency: "BDT", pageSize: 100 });
      expect(inTaka.items.some((r) => r.clientId === id)).toBe(false);
    });

    it("voids a dollar payment in dollars", async () => {
      const { id } = client(0);
      const { payment } = await api.finances.recordPayment(T, O, id, {
        amountMinor: 900,
        currency: "USD",
        paidOn: "2026-01-15",
        methodId: await cash(),
      });
      const voided = await api.finances.voidPayment(T, O, payment.id, { reason: "Wrong client" });
      expect(voided.entry).toMatchObject({ currency: "USD", balanceAfterMinor: 0 });
    });

    it("lets a template without invoices change its currency", async () => {
      const { id } = await createTemplate("SWAP", "USD");
      const updated = await api.office.invoiceTemplates.update(T, O, id, { currency: "BDT" });
      expect(updated.currency).toBe("BDT");
    });
  });

  describe("error cases", () => {
    it("refuses a new currency for a template that has invoices", async () => {
      const used = (await api.office.invoiceTemplates.list(T, O)).items.find((t) => t.isDefault)!;
      expect(used.canChangeCurrencyAndType).toBe(false);
      expect(
        await refusal(api.office.invoiceTemplates.update(T, O, used.id, { currency: "USD" })),
      ).toEqual({ status: 409, code: "TEMPLATE_HAS_INVOICES" });
    });

    it("refuses an office currency that already has money beside the current one", async () => {
      expect(
        await refusal(api.office.settings.updatePlatformCurrency(T, O, { currency: "USD" })),
      ).toEqual({ status: 409, code: "CURRENCY_IN_USE" });
    });
  });
});
