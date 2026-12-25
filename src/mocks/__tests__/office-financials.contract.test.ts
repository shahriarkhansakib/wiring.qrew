import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  ExpenseCategoryDtoSchema,
  ExpenseCategoryListDtoSchema,
  ExpenseDtoSchema,
  ExpenseTotalsDtoSchema,
  FileListDtoSchema,
  RequisitionDtoSchema,
  WalletDtoSchema,
  WalletListDtoSchema,
  WalletStatementDtoSchema,
  WalletTransactionDtoSchema,
} from "@/contracts";
import { newUuidV7, resolveOffice } from "../office-state";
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

describe("Office Financials MSW contract", () => {
  describe("happy paths", () => {
    it("auto-creates wallet on first requisition, records expense with category, and voids with reversing entry", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const resolved = resolveOffice(getStore(), { officeId });
      if ("response" in resolved) throw new Error("Expected office state");
      const actor = resolved.state.staffs[1] ?? resolved.state.staffs[0];
      // Clear actor's wallet to verify auto-creation on first requisition
      resolved.state.wallets = resolved.state.wallets.filter(
        (w) => w.ownerMembershipId.toLowerCase() !== actor.userId.toLowerCase()
      );

      const files = FileListDtoSchema.parse(
        await api.office.opsFiles.list(tenantId, officeId)
      );
      const targetFile = files.items[0];

      const req = RequisitionDtoSchema.parse(
        await api.office.requisitions.create(tenantId, officeId, {
          purpose: "Terminal handling",
          amountMinor: 500000,
          fileId: targetFile?.id,
        })
      );
      expect(req.number).toMatch(/^REQ-/);

      const walletsAfterReq = WalletListDtoSchema.parse(
        await api.office.wallets.list(tenantId, officeId)
      );
      const actorWallet = walletsAfterReq.items.find((w) => w.id === req.walletId)!;
      expect(actorWallet).toBeDefined();

      const cats = ExpenseCategoryListDtoSchema.parse(
        await api.office.expenseCategories.list(tenantId, officeId)
      );
      const cat = cats.items[0];

      const exp = ExpenseDtoSchema.parse(
        await api.office.expenses.create(tenantId, officeId, {
          categoryId: cat.id,
          amountMinor: 150000,
          description: "Emergency crane hire",
          fileId: targetFile?.id,
        })
      );
      expect(exp.number).toMatch(/^EXP-/);
      expect(exp.status).toBe("recorded");

      const stmtAfterDebit = WalletStatementDtoSchema.parse(
        await api.office.wallets.statement(tenantId, officeId, actorWallet.id)
      );
      expect(stmtAfterDebit.balanceMinor).toBe(-150000);
      expect(stmtAfterDebit.items[0]?.kind).toBe("expense");
      expect(stmtAfterDebit.items[0]?.balanceAfterMinor).toBe(-150000);

      if (targetFile) {
        const totals = ExpenseTotalsDtoSchema.parse(
          await api.office.expenses.totals(tenantId, officeId, { fileId: targetFile.id })
        );
        expect(totals.categories.find((c) => c.categoryId === cat.id)?.totalMinor).toBe(150000);
      }

      const voided = ExpenseDtoSchema.parse(
        await api.office.expenses.void(tenantId, officeId, exp.id, {
          reason: "Entered twice",
        })
      );
      expect(voided.status).toBe("voided");
      expect(voided.voidReason).toBe("Entered twice");

      const stmtAfterVoid = WalletStatementDtoSchema.parse(
        await api.office.wallets.statement(tenantId, officeId, actorWallet.id)
      );
      expect(stmtAfterVoid.balanceMinor).toBe(0);
      expect(stmtAfterVoid.items[0]?.kind).toBe("expense_void");
    });

    it("supports wallet creation, settlements (return/reimbursement), adjustments, and expense category lifecycle", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const newOwnerId = newUuidV7();
      const createdWallet = WalletDtoSchema.parse(
        await api.office.wallets.create(tenantId, officeId, {
          ownerMembershipId: newOwnerId,
          name: "Courier Wallet",
        })
      );
      expect(createdWallet.balanceMinor).toBe(0);

      const retTxn = WalletTransactionDtoSchema.parse(
        await api.office.wallets.settle(tenantId, officeId, createdWallet.id, {
          kind: "return",
          amountMinor: 2500,
          note: "Cash returned",
        })
      );
      expect(retTxn.balanceAfterMinor).toBe(-2500);

      const reimbTxn = WalletTransactionDtoSchema.parse(
        await api.office.wallets.settle(tenantId, officeId, createdWallet.id, {
          kind: "reimbursement",
          amountMinor: 5000,
        })
      );
      expect(reimbTxn.balanceAfterMinor).toBe(2500);

      const adjTxn = WalletTransactionDtoSchema.parse(
        await api.office.wallets.adjust(tenantId, officeId, createdWallet.id, {
          amountMinor: -500,
          reason: "Rounding correction",
        })
      );
      expect(adjTxn.balanceAfterMinor).toBe(2000);

      const cat = ExpenseCategoryDtoSchema.parse(
        await api.office.expenseCategories.create(tenantId, officeId, {
          name: "Toll Fees",
          token: "toll",
        })
      );
      expect(cat.token).toBe("TOLL");

      const updatedCat = ExpenseCategoryDtoSchema.parse(
        await api.office.expenseCategories.update(tenantId, officeId, cat.id, {
          name: "Bridge Tolls",
        })
      );
      expect(updatedCat.name).toBe("Bridge Tolls");

      const archivedCat = ExpenseCategoryDtoSchema.parse(
        await api.office.expenseCategories.archive(tenantId, officeId, cat.id)
      );
      expect(archivedCat.status).toBe("archived");
    });
  });

  describe("edge cases", () => {
    afterEach(() => void vi.useRealTimers());

    it("takes the day in Dhaka as today at 00:30, and the next day as the future", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const { items } = await api.office.expenseCategories.list(tenantId, officeId);
      vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-23T18:30:00.000Z") });
      const spendOn = (spentOn?: string) =>
        api.office.expenses.create(tenantId, officeId, {
          categoryId: items[0]!.id,
          amountMinor: 5000,
          description: "Night ferry",
          spentOn,
        });
      expect((await spendOn("2026-12-24")).spentOn).toBe("2026-12-24");
      expect((await spendOn()).spentOn).toBe("2026-12-24");
      await expect(spendOn("2026-12-25")).rejects.toMatchObject({ status: 422 });
    });

    it("keeps old expenses visible after their category is archived", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const cat = await api.office.expenseCategories.create(tenantId, officeId, {
        name: "Parking",
        token: "PARKING",
      });
      const exp = await api.office.expenses.create(tenantId, officeId, {
        categoryId: cat.id,
        amountMinor: 1200,
        description: "Port gate parking",
      });
      await api.office.expenseCategories.archive(tenantId, officeId, cat.id);

      const list = await api.office.expenses.list(tenantId, officeId);
      expect(list.items.some((e) => e.id === exp.id && e.categoryToken === "PARKING")).toBe(true);
    });

    it("reaches older expenses and wallet statement entries beyond page 1 when > 25 exist", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const cats = await api.office.expenseCategories.list(tenantId, officeId);
      const activeCat = cats.items[0];

      let lastExpenseWalletId = "";
      for (let i = 0; i < 27; i += 1) {
        const created = await api.office.expenses.create(tenantId, officeId, {
          categoryId: activeCat.id,
          amountMinor: 500 + i,
          description: `Paged expense ${i + 1}`,
        });
        lastExpenseWalletId = created.walletId;
      }

      const expPage1 = await api.office.expenses.list(tenantId, officeId, {
        page: 1,
        pageSize: 25,
      });
      const expPage2 = await api.office.expenses.list(tenantId, officeId, {
        page: 2,
        pageSize: 25,
      });
      expect(expPage1.items).toHaveLength(25);
      expect(expPage1.meta.totalPages).toBeGreaterThanOrEqual(2);
      expect(expPage2.items.length).toBeGreaterThanOrEqual(2);

      const stmtPage1 = await api.office.wallets.statement(tenantId, officeId, lastExpenseWalletId, {
        page: 1,
        pageSize: 25,
      });
      const stmtPage2 = await api.office.wallets.statement(tenantId, officeId, lastExpenseWalletId, {
        page: 2,
        pageSize: 25,
      });
      expect(stmtPage1.items).toHaveLength(25);
      expect(stmtPage1.meta.totalPages).toBeGreaterThanOrEqual(2);
      expect(stmtPage2.items.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe("error cases", () => {
    it("returns 422 for future spentOn, 409 for archived category or duplicate token, and 409 for double void", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const cats = await api.office.expenseCategories.list(tenantId, officeId);
      const activeCat = cats.items[0];

      const futureRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/expenses`, {
        method: "POST",
        body: {
          categoryId: activeCat.id,
          amountMinor: 1000,
          description: "Future expense",
          spentOn: "2099-01-01",
        },
      });
      expect(futureRes.status).toBe(422);
      expect(ApiErrorSchema.parse(futureRes.body).error.code).toBe("VALIDATION_ERROR");

      const dupTokenRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/expense-categories`,
        {
          method: "POST",
          body: { name: "Dup", token: activeCat.token },
        }
      );
      expect(dupTokenRes.status).toBe(409);
      expect(ApiErrorSchema.parse(dupTokenRes.body).error.code).toBe("CATEGORY_TOKEN_TAKEN");

      const archivedCat = await api.office.expenseCategories.create(tenantId, officeId, {
        name: "Temp",
        token: "TEMP_CAT",
      });
      await api.office.expenseCategories.archive(tenantId, officeId, archivedCat.id);

      const archivedExpRes = await rawRequest(`/tenants/${tenantId}/offices/${officeId}/expenses`, {
        method: "POST",
        body: {
          categoryId: archivedCat.id,
          amountMinor: 1000,
          description: "Blocked",
        },
      });
      expect(archivedExpRes.status).toBe(409);
      expect(ApiErrorSchema.parse(archivedExpRes.body).error.code).toBe("CATEGORY_ARCHIVED");

      const exp = await api.office.expenses.create(tenantId, officeId, {
        categoryId: activeCat.id,
        amountMinor: 1000,
        description: "To void",
      });
      await api.office.expenses.void(tenantId, officeId, exp.id, { reason: "Mistake" });

      const doubleVoidRes = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/expenses/${exp.id}/void`,
        {
          method: "POST",
          body: { reason: "Again" },
        }
      );
      expect(doubleVoidRes.status).toBe(409);
      expect(ApiErrorSchema.parse(doubleVoidRes.body).error.code).toBe("EXPENSE_ALREADY_VOIDED");
    });

    it("enforces Idempotency-Key replay and 409 reuse on create expense, settle wallet, and adjust wallet", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const cats = await api.office.expenseCategories.list(tenantId, officeId);
      const activeCat = cats.items.find((c) => c.status === "active")!;
      const wallets = await api.office.wallets.list(tenantId, officeId);
      const wallet = wallets.items[0]!;

      const expKey = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5c01";
      const firstExp = await api.office.expenses.create(
        tenantId,
        officeId,
        { categoryId: activeCat.id, amountMinor: 1200, description: "Idempotent expense" },
        expKey
      );
      const replayExp = await api.office.expenses.create(
        tenantId,
        officeId,
        { categoryId: activeCat.id, amountMinor: 1200, description: "Idempotent expense" },
        expKey
      );
      expect(replayExp.id).toBe(firstExp.id);

      await expect(
        api.office.expenses.create(
          tenantId,
          officeId,
          { categoryId: activeCat.id, amountMinor: 1500, description: "Idempotent expense" },
          expKey
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });

      const settleKey = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5c02";
      const firstSettle = await api.office.wallets.settle(
        tenantId,
        officeId,
        wallet.id,
        { kind: "return", amountMinor: 500, note: "Cash return" },
        settleKey
      );
      const replaySettle = await api.office.wallets.settle(
        tenantId,
        officeId,
        wallet.id,
        { kind: "return", amountMinor: 500, note: "Cash return" },
        settleKey
      );
      expect(replaySettle.id).toBe(firstSettle.id);

      await expect(
        api.office.wallets.settle(
          tenantId,
          officeId,
          wallet.id,
          { kind: "return", amountMinor: 600, note: "Cash return" },
          settleKey
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });

      const adjustKey = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5c03";
      const firstAdjust = await api.office.wallets.adjust(
        tenantId,
        officeId,
        wallet.id,
        { amountMinor: 300, reason: "Idempotent adjustment" },
        adjustKey
      );
      const replayAdjust = await api.office.wallets.adjust(
        tenantId,
        officeId,
        wallet.id,
        { amountMinor: 300, reason: "Idempotent adjustment" },
        adjustKey
      );
      expect(replayAdjust.id).toBe(firstAdjust.id);

      await expect(
        api.office.wallets.adjust(
          tenantId,
          officeId,
          wallet.id,
          { amountMinor: 400, reason: "Idempotent adjustment" },
          adjustKey
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
    });
  });
});
