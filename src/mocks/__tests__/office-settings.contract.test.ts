import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  CommerceOfficeSettingsDtoSchema,
  OFFICE_ERROR_CODES,
  OfficeSettingsDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { updatePlatformOfficeModulesState, updatePlatformTenantModulesState } from "../office-modules-state";
import { DEFAULT_OFFICE_CURRENCY, resolveOffice } from "../office-state";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  const tenant = store.getTenants()[0];
  if (!tenant) throw new Error("Expected at least one seeded tenant");
  const office = store.getOfficesByTenant(tenant.id)[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return { tenantId: tenant.id, officeId: office.id };
}

function firstOfficeId(): string {
  return firstTenantAndOffice().officeId;
}

function clearMoneyRecords(officeId: string) {
  const resolved = resolveOffice(getStore(), { officeId });
  if ("response" in resolved) throw new Error("Expected resolved office state");
  const { state } = resolved;
  state.requisitions = [];
  state.expenses = [];
  state.transactions = [];
  state.ecommerce.products = [];
  state.ecommerce.orders = [];
  for (const wallet of state.wallets) wallet.balanceMinor = 0;
  for (const staff of state.staffs) staff.walletBalanceMinor = 0;
  return state;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Settings MSW contract", () => {
  describe("happy paths", () => {
    it("reads default office settings seeded with DEFAULT_OFFICE_CURRENCY (BDT)", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const settings = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));

      expect(settings.officeId).toBe(officeId);
      expect(settings.currency).toBe(DEFAULT_OFFICE_CURRENCY);

      const commerceSettings = CommerceOfficeSettingsDtoSchema.parse(
        await api.office.settings.getCommerce(tenantId, officeId)
      );
      expect(commerceSettings).toEqual({ currency: "BDT", minorUnits: 2 });
    });

    it("relabels office currency via platform route while keeping issued invoice currency", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const { tenantId, officeId } = firstTenantAndOffice();

      updatePlatformTenantModulesState(store, tenantId, { granted: ["settings"] });
      updatePlatformOfficeModulesState(
        store,
        tenantId,
        officeId,
        { granted: ["settings"], enabled: ["settings"] },
        null
      );

      // Reading commerce/settings works even without products module granted
      const before = CommerceOfficeSettingsDtoSchema.parse(
        await api.office.settings.getCommerce(tenantId, officeId)
      );
      expect(before).toEqual({ currency: "BDT", minorUnits: 2 });

      const resolved = resolveOffice(store, { officeId });
      if ("response" in resolved) throw new Error("Expected resolved office");
      resolved.state.files[0].invoices.push(
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000101",
          invoiceNo: "INV-DRAFT-1",
          status: "draft",
          totalMinor: 100000,
          currency: "BDT",
          issuedAt: null,
        },
        {
          id: "0195a1b2-3c4d-7e8f-9a0b-000000000102",
          invoiceNo: "INV-ISSUED-1",
          status: "issued",
          totalMinor: 100000,
          currency: "BDT",
          issuedAt: "2026-12-01T10:00:00.000Z",
        }
      );

      const updated = CommerceOfficeSettingsDtoSchema.parse(
        await api.office.settings.updatePlatformCurrency(tenantId, officeId, { currency: "USD" })
      );
      expect(updated).toEqual({ currency: "USD", minorUnits: 2 });

      expect(resolved.state.staffs[0].currency).toBe("USD");
      expect(resolved.state.ecommerce.products[0].currency).toBe("USD");
      expect(resolved.state.files[0].currency).toBe("USD");
      expect(resolved.state.files[0].invoices[0].currency).toBe("USD");
      expect(resolved.state.files[0].invoices[1].currency).toBe("BDT");
    });

    it("changes currency while the office has no money records and stamps new records", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      clearMoneyRecords(officeId);

      const updated = OfficeSettingsDtoSchema.parse(
        await api.office.settings.update(officeId, { currency: "USD" })
      );
      expect(updated.currency).toBe("USD");

      const refetched = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));
      expect(refetched.currency).toBe("USD");

      const req = await api.office.requisitions.create(tenantId, officeId, {
        purpose: "Local courier",
        amountMinor: 5000,
      });
      expect(req.requestedAmountMinor).toBe(5000);

      const cats = await api.office.expenseCategories.list(tenantId, officeId);
      const exp = await api.office.expenses.create(tenantId, officeId, {
        categoryId: cats.items[0].id,
        amountMinor: 2000,
        description: "Stamp duty",
      });
      expect(exp.amountMinor).toBe(2000);
    });
  });

  describe("edge cases", () => {
    it("treats PATCH with the same currency as a 200 no-op even when money records exist", async () => {
      const officeId = firstOfficeId();
      const before = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));

      const sameWhileLocked = OfficeSettingsDtoSchema.parse(
        await api.office.settings.update(officeId, { currency: before.currency })
      );
      expect(sameWhileLocked.currency).toBe(before.currency);
      expect(sameWhileLocked.updatedAt).toBe(before.updatedAt);

      clearMoneyRecords(officeId);
      const sameWhileEmpty = OfficeSettingsDtoSchema.parse(
        await api.office.settings.update(officeId, { currency: before.currency })
      );
      expect(sameWhileEmpty.currency).toBe(before.currency);
      expect(sameWhileEmpty.updatedAt).toBe(before.updatedAt);
    });
  });

  describe("error cases", () => {
    it("returns 409 CURRENCY_DECIMALS_LOCKED when changing decimals with existing amounts, and allows it when empty", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const { tenantId, officeId } = firstTenantAndOffice();

      updatePlatformTenantModulesState(store, tenantId, { granted: ["settings"] });
      updatePlatformOfficeModulesState(
        store,
        tenantId,
        officeId,
        { granted: ["settings"], enabled: ["settings"] },
        null
      );

      const refused = await rawRequest(`/platform/tenants/${tenantId}/offices/${officeId}/currency`, {
        method: "PUT",
        body: { currency: "JPY" },
      });
      expect(refused.status).toBe(409);
      const err = ApiErrorSchema.parse(refused.body).error;
      expect(err.code).toBe("CURRENCY_DECIMALS_LOCKED");
      expect(err.message).toContain("decimals");

      const afterRefusal = CommerceOfficeSettingsDtoSchema.parse(
        await api.office.settings.getPlatformCurrency(tenantId, officeId)
      );
      expect(afterRefusal.currency).toBe("BDT");

      clearMoneyRecords(officeId);
      const jpy = CommerceOfficeSettingsDtoSchema.parse(
        await api.office.settings.updatePlatformCurrency(tenantId, officeId, { currency: "JPY" })
      );
      expect(jpy).toEqual({ currency: "JPY", minorUnits: 0 });
    });

    it("returns 403 MODULE_NOT_GRANTED when settings module is not granted", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);
      const { tenantId, officeId } = firstTenantAndOffice();

      updatePlatformOfficeModulesState(store, tenantId, officeId, { granted: [], enabled: [] }, null);

      const res = await rawRequest(`/platform/tenants/${tenantId}/offices/${officeId}/currency`);
      expect(res.status).toBe(403);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe("MODULE_NOT_GRANTED");
    });

    it("returns 409 OFFICE_CURRENCY_LOCKED when changing currency after any money record exists", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const state = clearMoneyRecords(officeId);

      // 1. Non-zero wallet balance locks currency
      state.wallets[0].balanceMinor = 100;
      const lockedByWallet = await rawRequest(`/offices/${officeId}/settings`, {
        method: "PATCH",
        body: { currency: "USD" },
      });
      expect(lockedByWallet.status).toBe(409);
      expect(ApiErrorSchema.parse(lockedByWallet.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );

      // 2. Requisition alone locks currency
      clearMoneyRecords(officeId);
      await api.office.requisitions.create(tenantId, officeId, {
        purpose: "Lock test",
        amountMinor: 1000,
      });
      const lockedByReq = await rawRequest(`/offices/${officeId}/settings`, {
        method: "PATCH",
        body: { currency: "USD" },
      });
      expect(lockedByReq.status).toBe(409);
      expect(ApiErrorSchema.parse(lockedByReq.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );

      // 3. Expense / ledger transaction locks currency (even if wallet balance later returns to 0)
      clearMoneyRecords(officeId);
      const cats = await api.office.expenseCategories.list(tenantId, officeId);
      const exp = await api.office.expenses.create(tenantId, officeId, {
        categoryId: cats.items[0].id,
        amountMinor: 1000,
        description: "Lock test expense",
      });
      await api.office.expenses.void(tenantId, officeId, exp.id, { reason: "Void lock test" });
      const lockedByExpAndTxn = await rawRequest(`/offices/${officeId}/settings`, {
        method: "PATCH",
        body: { currency: "USD" },
      });
      expect(lockedByExpAndTxn.status).toBe(409);
      expect(ApiErrorSchema.parse(lockedByExpAndTxn.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );

      // 4. E-commerce product locks currency
      clearMoneyRecords(officeId);
      const prod = await api.office.ecommerce.products.create(officeId, {
        name: "Lock Product",
        sku: "QW-LOCK-1",
        priceMinor: 10000,
        category: "Food & Beverage",
        description: "Locks currency",
        minimum: 1,
        initialStock: 5,
      });
      const lockedByProduct = await rawRequest(`/offices/${officeId}/settings`, {
        method: "PATCH",
        body: { currency: "USD" },
      });
      expect(lockedByProduct.status).toBe(409);
      expect(ApiErrorSchema.parse(lockedByProduct.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );

      // 5. E-commerce order locks currency even if products array were cleared
      await api.office.ecommerce.orders.create(officeId, {
        customerName: "Lock Customer",
        productId: prod.id,
        quantity: 1,
      });
      const st = resolveOffice(getStore(), { officeId });
      if ("response" in st) throw new Error("Expected resolved office");
      st.state.ecommerce.products = [];
      const lockedByOrder = await rawRequest(`/offices/${officeId}/settings`, {
        method: "PATCH",
        body: { currency: "USD" },
      });
      expect(lockedByOrder.status).toBe(409);
      expect(ApiErrorSchema.parse(lockedByOrder.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );
    });

    it("returns 422 VALIDATION_ERROR for lowercase, unknown, or extra keys and 404 for unknown officeId", async () => {
      const officeId = firstOfficeId();
      clearMoneyRecords(officeId);

      for (const body of [{ currency: "bdt" }, { currency: "XXX" }, { currency: "BDT", extra: 1 }]) {
        const res = await rawRequest(`/offices/${officeId}/settings`, {
          method: "PATCH",
          body,
        });
        expect(res.status).toBe(422);
        expect(ApiErrorSchema.parse(res.body).error.code).toBe(
          OFFICE_ERROR_CODES.validationError
        );
      }

      const missingGet = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/settings`);
      expect(missingGet.status).toBe(404);
      expect(ApiErrorSchema.parse(missingGet.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );

      const missingPatch = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/settings`, {
        method: "PATCH",
        body: { currency: "BDT" },
      });
      expect(missingPatch.status).toBe(404);
      expect(ApiErrorSchema.parse(missingPatch.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );
    });
  });
});
