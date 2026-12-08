import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ERROR_CODES,
  OfficeRequisitionDtoSchema,
  PaginatedOfficeWalletTransactionsResponseSchema,
  PaginatedOfficeWalletsResponseSchema,
  TransitionRequisitionResponseSchema,
} from "@/contracts";
import { TEST_API_BASE_URL, rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstOfficeId(): string {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

describe("Office Requisitions MSW contract", () => {
  it("supports pending -> approved -> disbursed with atomic credit ledger entry", async () => {
    const officeId = firstOfficeId();
    const walletsBefore = PaginatedOfficeWalletsResponseSchema.parse(
      await api.office.wallets.list(officeId)
    );
    const pending = (await api.office.requisitions.list(officeId)).items[0];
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
    expect(approved.ledgerTransaction).toBeNull();

    const disbursed = TransitionRequisitionResponseSchema.parse(
      await api.office.requisitions.transition(officeId, pending.id, { action: "disburse" })
    );
    expect(disbursed.requisition.status).toBe("disbursed");
    expect(disbursed.ledgerTransaction?.type).toBe("credit");
    expect(disbursed.ledgerTransaction?.balanceAfterMinor).toBe(
      requesterWalletBefore.balanceMinor + 30000
    );

    const txns = PaginatedOfficeWalletTransactionsResponseSchema.parse(
      await api.office.wallets.listTransactions(officeId, requesterWalletBefore.id)
    );
    expect(txns.items[0]?.id).toBe(disbursed.ledgerTransaction?.id);
  });

  it("enforces 409 REQUISITION_INVALID_TRANSITION, 403 self-approval, and 422 missing rejectionReason", async () => {
    const officeId = firstOfficeId();
    const pending = (await api.office.requisitions.list(officeId)).items[0];

    const badTransition = await rawRequest(
      `/offices/${officeId}/requisitions/${pending.id}/transition`,
      { method: "POST", body: { action: "disburse" } }
    );
    expect(badTransition.status).toBe(409);
    expect(ApiErrorSchema.parse(badTransition.body).error.code).toBe(
      OFFICE_ERROR_CODES.requisitionInvalidTransition
    );

    const missingReason = await rawRequest(
      `/offices/${officeId}/requisitions/${pending.id}/transition`,
      { method: "POST", body: { action: "reject", rejectionReason: "   " } }
    );
    expect(missingReason.status).toBe(422);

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
  });
});
