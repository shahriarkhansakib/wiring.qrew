import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ERROR_CODES,
  OfficeExpenseDtoSchema,
  OfficeRequisitionDtoSchema,
  OfficeSettingsDtoSchema,
  PaginatedOfficeWalletTransactionsResponseSchema,
  PaginatedOfficeWalletsResponseSchema,
  TransitionRequisitionResponseSchema,
} from "@/contracts";
import { resolveOffice } from "../office-state";
import { TEST_API_BASE_URL, rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstOfficeId(): string {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

describe("Office Financials MSW contract", () => {
  describe("happy paths", () => {
    it("supports pending -> approved -> disbursed with atomic credit ledger entry and wallet balance increase", async () => {
      const officeId = firstOfficeId();
      const walletsBefore = PaginatedOfficeWalletsResponseSchema.parse(
        await api.office.wallets.list(officeId)
      );
      const reqList = await api.office.requisitions.list(officeId);
      const pending = reqList.items[0];
      const requesterWalletBefore = walletsBefore.items.find(
        (w) => w.userId === pending.requestedByUserId
      )!;

      const updatedAmount = OfficeRequisitionDtoSchema.parse(
        await api.office.requisitions.updateAmount(officeId, pending.id, { amountMinor: 30000 })
      );
      expect(updatedAmount.amountMinor).toBe(30000);

      const approved = TransitionRequisitionResponseSchema.parse(
        await api.office.requisitions.transition(officeId, pending.id, { action: "approve" })
      );
      expect(approved.requisition.status).toBe("approved");
      expect(approved.requisition.decidedBy).not.toBeNull();
      expect(approved.requisition.decidedAt).not.toBeNull();
      expect(approved.ledgerTransaction).toBeNull();

      const disbursed = TransitionRequisitionResponseSchema.parse(
        await api.office.requisitions.transition(officeId, pending.id, { action: "disburse" })
      );
      expect(disbursed.requisition.status).toBe("disbursed");
      expect(disbursed.ledgerTransaction?.type).toBe("credit");
      expect(disbursed.ledgerTransaction?.referenceType).toBe("requisition");
      expect(disbursed.ledgerTransaction?.amountMinor).toBe(30000);
      expect(disbursed.ledgerTransaction?.balanceAfterMinor).toBe(
        requesterWalletBefore.balanceMinor + 30000
      );

      const txns = PaginatedOfficeWalletTransactionsResponseSchema.parse(
        await api.office.wallets.listTransactions(officeId, requesterWalletBefore.id)
      );
      expect(txns.items[0]?.id).toBe(disbursed.ledgerTransaction?.id);
    });

    it("allows wallets to go negative on expense creation and creates expense_reversal credit on archive", async () => {
      const officeId = firstOfficeId();
      const walletsBefore = await api.office.wallets.list(officeId);
      const actorWallet = walletsBefore.items[1] ?? walletsBefore.items[0];
      const hugeExpenseAmount = actorWallet.balanceMinor + 150000;

      const settings = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));
      const files = await api.office.files.list(officeId);
      const targetFile = files.items[0];

      const expense = OfficeExpenseDtoSchema.parse(
        await api.office.expenses.create(officeId, {
          fileId: targetFile.id,
          amountMinor: hugeExpenseAmount,
          description: "Emergency port crane hire",
        })
      );
      expect(expense.currency).toBe(settings.currency);
      expect(expense.amountMinor).toBe(hugeExpenseAmount);

      const walletsAfterDebit = await api.office.wallets.list(officeId);
      const debitedWallet = walletsAfterDebit.items.find((w) => w.id === actorWallet.id)!;
      expect(debitedWallet.balanceMinor).toBe(-150000);

      const fileAfterDebit = await api.office.files.get(officeId, targetFile.id);
      expect(fileAfterDebit.totalExpensesMinor).toBe(
        targetFile.totalExpensesMinor + hugeExpenseAmount
      );

      const archived = OfficeExpenseDtoSchema.parse(
        await api.office.expenses.archive(officeId, expense.id, { archived: true })
      );
      expect(archived.lifecycleStatus).toBe("archived");

      const txns = await api.office.wallets.listTransactions(officeId, actorWallet.id);
      expect(txns.items[0]?.referenceType).toBe("expense_reversal");
      expect(txns.items[0]?.type).toBe("credit");
      expect(txns.items[1]?.referenceType).toBe("expense");
      expect(txns.items[1]?.type).toBe("debit");

      const walletsAfterReversal = await api.office.wallets.list(officeId);
      const restoredWallet = walletsAfterReversal.items.find((w) => w.id === actorWallet.id)!;
      expect(restoredWallet.balanceMinor).toBe(actorWallet.balanceMinor);

      const fileAfterArchive = await api.office.files.get(officeId, targetFile.id);
      expect(fileAfterArchive.totalExpensesMinor).toBe(targetFile.totalExpensesMinor);

      // Un-archiving re-applies the debit, reduces wallet (negative allowed), and restores file total
      const unarchived = OfficeExpenseDtoSchema.parse(
        await api.office.expenses.archive(officeId, expense.id, { archived: false })
      );
      expect(unarchived.lifecycleStatus).toBe("active");

      const txnsAfterUnarchive = await api.office.wallets.listTransactions(officeId, actorWallet.id);
      expect(txnsAfterUnarchive.items[0]?.referenceType).toBe("expense");
      expect(txnsAfterUnarchive.items[0]?.referenceId).toBe(expense.id);
      expect(txnsAfterUnarchive.items[0]?.type).toBe("debit");
      expect(txnsAfterUnarchive.items[0]?.amountMinor).toBe(hugeExpenseAmount);

      const walletAfterUnarchive = (await api.office.wallets.list(officeId)).items.find(
        (w) => w.id === actorWallet.id
      )!;
      expect(walletAfterUnarchive.balanceMinor).toBe(-150000);

      const fileAfterUnarchive = await api.office.files.get(officeId, targetFile.id);
      expect(fileAfterUnarchive.totalExpensesMinor).toBe(
        targetFile.totalExpensesMinor + hugeExpenseAmount
      );
    });

    it("populates decidedBy, decidedAt, and rejectionReason when rejecting", async () => {
      const officeId = firstOfficeId();
      const settings = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));
      const created = OfficeRequisitionDtoSchema.parse(
        await api.office.requisitions.create(officeId, {
          purpose: "Unplanned travel",
          amountMinor: 12000,
        })
      );
      expect(created.currency).toBe(settings.currency);

      const rejected = TransitionRequisitionResponseSchema.parse(
        await api.office.requisitions.transition(officeId, created.id, {
          action: "reject",
          rejectionReason: "Out of quarterly budget",
        })
      );
      expect(rejected.requisition.status).toBe("rejected");
      expect(rejected.requisition.rejectionReason).toBe("Out of quarterly budget");
      expect(rejected.requisition.decidedBy).not.toBeNull();
      expect(rejected.ledgerTransaction).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("allows a wallet balance to go negative after creating an unlinked expense", async () => {
      const officeId = firstOfficeId();
      const wallets = await api.office.wallets.list(officeId);
      const actorWallet = wallets.items[1] ?? wallets.items[0];

      const expense = OfficeExpenseDtoSchema.parse(
        await api.office.expenses.create(officeId, {
          amountMinor: actorWallet.balanceMinor + 25000,
          description: "After-hours tugboat fee",
        })
      );
      expect(expense.currency).toBe(actorWallet.currency);

      const updatedWallet = (await api.office.wallets.list(officeId)).items.find(
        (w) => w.id === actorWallet.id
      )!;
      expect(updatedWallet.balanceMinor).toBe(-25000);
    });
  });

  describe("error cases", () => {
    it("enforces 409 REQUISITION_INVALID_TRANSITION, 403 self-approval, and 422 currency/reason rules", async () => {
      const officeId = firstOfficeId();
      const pending = (await api.office.requisitions.list(officeId)).items[0];

      // pending -> disburse is invalid
      const badTransition = await rawRequest(
        `/offices/${officeId}/requisitions/${pending.id}/transition`,
        { method: "POST", body: { action: "disburse" } }
      );
      expect(badTransition.status).toBe(409);
      expect(ApiErrorSchema.parse(badTransition.body).error.code).toBe(
        OFFICE_ERROR_CODES.requisitionInvalidTransition
      );

      // reject without rejectionReason -> 422
      const missingReason = await rawRequest(
        `/offices/${officeId}/requisitions/${pending.id}/transition`,
        { method: "POST", body: { action: "reject", rejectionReason: "   " } }
      );
      expect(missingReason.status).toBe(422);

      // self-approval -> 403 FORBIDDEN
      const selfApproveRes = await fetch(
        `${TEST_API_BASE_URL}/offices/${officeId}/requisitions/${pending.id}/transition`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-mock-actor-user-id": pending.requestedByUserId,
          },
          body: JSON.stringify({ action: "approve" }),
        }
      );
      expect(selfApproveRes.status).toBe(403);
      expect(ApiErrorSchema.parse(await selfApproveRes.json()).error.code).toBe("FORBIDDEN");

      // client-supplied currency in create payloads -> 422 VALIDATION_ERROR (.strict())
      const settings = await api.office.settings.get(officeId);
      const file = (await api.office.files.list(officeId)).items[0];

      const expenseWithCurrency = await rawRequest(`/offices/${officeId}/expenses`, {
        method: "POST",
        body: {
          fileId: file.id,
          currency: settings.currency,
          amountMinor: 1000,
          description: "Client-supplied currency",
        },
      });
      expect(expenseWithCurrency.status).toBe(422);
      expect(ApiErrorSchema.parse(expenseWithCurrency.body).error.code).toBe(
        OFFICE_ERROR_CODES.validationError
      );

      const reqWithCurrency = await rawRequest(`/offices/${officeId}/requisitions`, {
        method: "POST",
        body: {
          purpose: "Client-supplied currency",
          currency: settings.currency,
          amountMinor: 1000,
        },
      });
      expect(reqWithCurrency.status).toBe(422);
      expect(ApiErrorSchema.parse(reqWithCurrency.body).error.code).toBe(
        OFFICE_ERROR_CODES.validationError
      );

      const fileWithCurrency = await rawRequest(`/offices/${officeId}/files`, {
        method: "POST",
        body: {
          fileCode: "FILE-CURR",
          title: "Client-supplied currency",
          currency: settings.currency,
        },
      });
      expect(fileWithCurrency.status).toBe(422);
      expect(ApiErrorSchema.parse(fileWithCurrency.body).error.code).toBe(
        OFFICE_ERROR_CODES.validationError
      );
    });

    it("enforces backend equality assertions when state has a forced currency mismatch", async () => {
      const officeId = firstOfficeId();
      const resolved = resolveOffice(getStore(), { officeId });
      if ("response" in resolved) throw new Error("Expected resolved office state");
      const { state } = resolved;

      const mismatchCurrency = state.currency === "USD" ? "EUR" : "USD";
      const file = state.files[0];
      file.currency = mismatchCurrency;

      const expenseMismatch = await rawRequest(`/offices/${officeId}/expenses`, {
        method: "POST",
        body: {
          fileId: file.id,
          amountMinor: 1000,
          description: "Forced file currency mismatch",
        },
      });
      expect(expenseMismatch.status).toBe(422);
      const expenseErr = ApiErrorSchema.parse(expenseMismatch.body);
      expect(expenseErr.error.details?.[0]?.field).toBe("currency");

      // Restore file currency and force wallet mismatch on disbursement
      file.currency = state.currency;
      const req = state.requisitions[0];
      await api.office.requisitions.transition(officeId, req.id, { action: "approve" });
      const requesterWallet = state.wallets.find(
        (w) => w.userId.toLowerCase() === req.requestedByUserId.toLowerCase()
      )!;
      requesterWallet.currency = mismatchCurrency;

      const disburseMismatch = await rawRequest(
        `/offices/${officeId}/requisitions/${req.id}/transition`,
        { method: "POST", body: { action: "disburse" } }
      );
      expect(disburseMismatch.status).toBe(422);
      const disburseErr = ApiErrorSchema.parse(disburseMismatch.body);
      expect(disburseErr.error.details?.[0]?.field).toBe("currency");
    });

    it("returns 404 OFFICE_WALLET_NOT_FOUND when creating an expense for an actor with no wallet", async () => {
      const officeId = firstOfficeId();
      const walletsBefore = await api.office.wallets.list(officeId);

      const res = await fetch(`${TEST_API_BASE_URL}/offices/${officeId}/expenses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-mock-actor-user-id": "0195a1b2-3c4d-7e8f-9a0b-999999999999",
        },
        body: JSON.stringify({
          amountMinor: 1000,
          description: "Actor without office wallet",
        }),
      });
      expect(res.status).toBe(404);
      expect(ApiErrorSchema.parse(await res.json()).error.code).toBe(
        OFFICE_ERROR_CODES.walletNotFound
      );

      const walletsAfter = await api.office.wallets.list(officeId);
      expect(walletsAfter.items[0]?.balanceMinor).toBe(walletsBefore.items[0]?.balanceMinor);
    });
  });
});
