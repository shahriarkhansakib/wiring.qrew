import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import { DEFAULT_PAYMENT_METHOD_NAMES } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { getCommerceOfficeState } from "../commerce-products-state";
import { setMockControls } from "../inject";
import { setupMockApi } from "./helpers";

const TENANT_ID = SEED_IDS.tenant.sst;
const OFFICE_ID = SEED_IDS.office.chittagong;

describe("finances mock contracts", () => {
  const getDb = setupMockApi();

  describe("happy paths", () => {
    it("seeds default payment methods and supports create, rename, reorder, and archive", async () => {
      const initial = await api.finances.listPaymentMethods(TENANT_ID, OFFICE_ID);
      expect(initial.items.map((m) => m.name)).toEqual([...DEFAULT_PAYMENT_METHOD_NAMES]);

      const created = await api.finances.createPaymentMethod(TENANT_ID, OFFICE_ID, {
        name: "Wire",
      });
      expect(created.name).toBe("Wire");
      expect(created.status).toBe("active");

      const renamed = await api.finances.renamePaymentMethod(TENANT_ID, OFFICE_ID, created.id, {
        name: "SWIFT Wire",
      });
      expect(renamed.name).toBe("SWIFT Wire");

      const allIds = [...initial.items.map((m) => m.id), created.id];
      const reversedIds = [...allIds].reverse();
      const reordered = await api.finances.reorderPaymentMethods(TENANT_ID, OFFICE_ID, {
        ids: reversedIds,
      });
      expect(reordered.items.map((m) => m.id)).toEqual(reversedIds);

      const archived = await api.finances.archivePaymentMethod(TENANT_ID, OFFICE_ID, created.id);
      expect(archived.status).toBe("archived");
    });

    it("reads summary, balances, client ledger, records payment, voids payment, and posts adjustment", async () => {
      const summary = await api.finances.getSummary(TENANT_ID, OFFICE_ID);
      expect(summary.totalOwedMinor).toBeGreaterThanOrEqual(0);
      expect(summary.totalCreditMinor).toBeGreaterThanOrEqual(0);
      expect(summary.collectedThisMonthMinor).toBeGreaterThanOrEqual(0);

      const balances = await api.finances.listBalances(TENANT_ID, OFFICE_ID);
      expect(balances.items.length).toBeGreaterThan(0);

      const customers = getCommerceOfficeState(getDb(), TENANT_ID, OFFICE_ID).customers;
      const clientId = customers[0]!.id;
      const methods = await api.finances.listPaymentMethods(TENANT_ID, OFFICE_ID);
      const methodId = methods.items[0]!.id;

      const beforeLedger = await api.finances.getClientLedger(TENANT_ID, OFFICE_ID, clientId);
      const paid = await api.finances.recordPayment(TENANT_ID, OFFICE_ID, clientId, {
        amountMinor: 10_000,
        paidOn: "2026-01-15",
        methodId,
        reference: "REF-100",
      });
      expect(paid.payment.number).toMatch(/^MR-\d{4}$/);
      expect(paid.entry.amountMinor).toBe(-10_000);

      const payments = await api.finances.listPayments(TENANT_ID, OFFICE_ID, { clientId });
      expect(payments.items.some((p) => p.id === paid.payment.id)).toBe(true);

      const voided = await api.finances.voidPayment(TENANT_ID, OFFICE_ID, paid.payment.id, {
        reason: "Entered wrong amount",
      });
      expect(voided.payment.status).toBe("voided");
      expect(voided.payment.number).toBe(paid.payment.number);
      expect(voided.entry.kind).toBe("payment_reversal");
      expect(voided.entry.amountMinor).toBe(10_000);

      const adjusted = await api.finances.adjustLedger(TENANT_ID, OFFICE_ID, clientId, {
        amountMinor: 2_500,
        reason: "Late fee adjustment",
        occurredOn: "2026-01-16",
      });
      expect(adjusted.kind).toBe("adjustment");
      expect(adjusted.amountMinor).toBe(2_500);

      const afterLedger = await api.finances.getClientLedger(TENANT_ID, OFFICE_ID, clientId);
      expect(afterLedger.balanceMinor).toBe(beforeLedger.balanceMinor + 2_500);
    });
  });

  describe("edge cases", () => {
    it("computes opening and closing balances for a date range and honors empty mode", async () => {
      const customers = getCommerceOfficeState(getDb(), TENANT_ID, OFFICE_ID).customers;
      const clientId = customers[0]!.id;

      const full = await api.finances.getClientLedger(TENANT_ID, OFFICE_ID, clientId);
      expect(full.openingBalanceMinor).toBe(0);
      expect(full.closingBalanceMinor).toBe(full.balanceMinor);

      const futureRange = await api.finances.getClientLedger(TENANT_ID, OFFICE_ID, clientId, {
        from: "2099-01-01",
      });
      expect(futureRange.openingBalanceMinor).toBe(full.balanceMinor);
      expect(futureRange.items).toEqual([]);

      setMockControls({ empty: true });
      const emptyBalances = await api.finances.listBalances(TENANT_ID, OFFICE_ID);
      expect(emptyBalances.items).toEqual([]);
      const emptyMethods = await api.finances.listPaymentMethods(TENANT_ID, OFFICE_ID);
      expect(emptyMethods.items).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("rejects recording payment with an archived method, duplicate method names, and double void", async () => {
      const methods = await api.finances.listPaymentMethods(TENANT_ID, OFFICE_ID);
      const targetMethod = methods.items[methods.items.length - 1]!;
      await api.finances.archivePaymentMethod(TENANT_ID, OFFICE_ID, targetMethod.id);

      const customers = getCommerceOfficeState(getDb(), TENANT_ID, OFFICE_ID).customers;
      const clientId = customers[0]!.id;

      try {
        await api.finances.recordPayment(TENANT_ID, OFFICE_ID, clientId, {
          amountMinor: 5_000,
          paidOn: "2026-01-15",
          methodId: targetMethod.id,
        });
        expect.unreachable("Should reject archived payment method");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) {
          expect(err.status).toBe(422);
          expect(err.details[0]?.field).toBe("methodId");
        }
      }

      await expect(
        api.finances.createPaymentMethod(TENANT_ID, OFFICE_ID, { name: "cash" })
      ).rejects.toMatchObject({ status: 409 });

      const activeMethod = methods.items[0]!;
      const recorded = await api.finances.recordPayment(TENANT_ID, OFFICE_ID, clientId, {
        amountMinor: 1_000,
        paidOn: "2026-01-15",
        methodId: activeMethod.id,
      });
      await api.finances.voidPayment(TENANT_ID, OFFICE_ID, recorded.payment.id, {
        reason: "Duplicate",
      });
      await expect(
        api.finances.voidPayment(TENANT_ID, OFFICE_ID, recorded.payment.id, {
          reason: "Again",
        })
      ).rejects.toMatchObject({ status: 409 });
    });

    it("enforces Idempotency-Key replay, 409 reuse, and future payment date 422", async () => {
      const balances = await api.finances.listBalances(TENANT_ID, OFFICE_ID);
      const methods = await api.finances.listPaymentMethods(TENANT_ID, OFFICE_ID);
      const clientId = balances.items[0]!.clientId;
      const activeMethod = methods.items[0]!;

      // Future payment date -> 422 with paidOn field detail
      await expect(
        api.finances.recordPayment(TENANT_ID, OFFICE_ID, clientId, {
          amountMinor: 1_000,
          paidOn: "2099-01-01",
          methodId: activeMethod.id,
        })
      ).rejects.toMatchObject({
        status: 422,
        details: [expect.objectContaining({ field: "paidOn" })],
      });

      // Record payment with Idempotency-Key -> replay returns exact same payment, no duplicate
      const payKey = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5b01";
      const firstPay = await api.finances.recordPayment(
        TENANT_ID,
        OFFICE_ID,
        clientId,
        { amountMinor: 2_500, paidOn: "2026-01-15", methodId: activeMethod.id },
        payKey
      );
      const replayPay = await api.finances.recordPayment(
        TENANT_ID,
        OFFICE_ID,
        clientId,
        { amountMinor: 2_500, paidOn: "2026-01-15", methodId: activeMethod.id },
        payKey
      );
      expect(replayPay.payment.id).toBe(firstPay.payment.id);
      expect(replayPay.payment.number).toBe(firstPay.payment.number);

      // Same key with different payload -> 409 IDEMPOTENCY_KEY_REUSED
      await expect(
        api.finances.recordPayment(
          TENANT_ID,
          OFFICE_ID,
          clientId,
          { amountMinor: 3_000, paidOn: "2026-01-15", methodId: activeMethod.id },
          payKey
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });

      // Two different keys with same payload -> two separate payments
      const secondPay = await api.finances.recordPayment(
        TENANT_ID,
        OFFICE_ID,
        clientId,
        { amountMinor: 2_500, paidOn: "2026-01-15", methodId: activeMethod.id },
        "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5b02"
      );
      expect(secondPay.payment.id).not.toBe(firstPay.payment.id);

      // Adjust ledger with Idempotency-Key -> replay & 409 reuse
      const adjKey = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5b03";
      const firstAdj = await api.finances.adjustLedger(
        TENANT_ID,
        OFFICE_ID,
        clientId,
        { amountMinor: 1_500, reason: "Idempotent charge" },
        adjKey
      );
      const replayAdj = await api.finances.adjustLedger(
        TENANT_ID,
        OFFICE_ID,
        clientId,
        { amountMinor: 1_500, reason: "Idempotent charge" },
        adjKey
      );
      expect(replayAdj.id).toBe(firstAdj.id);

      await expect(
        api.finances.adjustLedger(
          TENANT_ID,
          OFFICE_ID,
          clientId,
          { amountMinor: 2_000, reason: "Idempotent charge" },
          adjKey
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
    });
  });
});
