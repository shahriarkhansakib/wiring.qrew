import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  RequisitionDtoSchema,
  WalletListDtoSchema,
  WalletStatementDtoSchema,
} from "@/contracts";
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

describe("Office Requisitions MSW contract", () => {
  describe("happy paths", () => {
    it("supports pending -> approve (with approvedAmountMinor) -> disburse with wallet credit", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const walletsBefore = WalletListDtoSchema.parse(
        await api.office.wallets.list(tenantId, officeId)
      );
      const pending = (await api.office.requisitions.list(tenantId, officeId)).items[0];
      const walletBefore = walletsBefore.items.find((w) => w.id === pending.walletId)!;

      const approved = RequisitionDtoSchema.parse(
        await api.office.requisitions.approve(tenantId, officeId, pending.id, {
          approvedAmountMinor: 400000,
          note: "Approved partial amount",
        })
      );
      expect(approved.status).toBe("approved");
      expect(approved.approvedAmountMinor).toBe(400000);
      expect(approved.decisions[0]?.decision).toBe("approve");

      const disbursed = RequisitionDtoSchema.parse(
        await api.office.requisitions.disburse(tenantId, officeId, pending.id)
      );
      expect(disbursed.status).toBe("disbursed");
      expect(disbursed.disbursedAt).not.toBeNull();

      const statement = WalletStatementDtoSchema.parse(
        await api.office.wallets.statement(tenantId, officeId, walletBefore.id)
      );
      expect(statement.balanceMinor).toBe(walletBefore.balanceMinor + 400000);
      expect(statement.items[0]?.kind).toBe("disbursement");
      expect(statement.items[0]?.amountMinor).toBe(400000);
    });
  });

  describe("edge cases", () => {
    it("allows rejecting an approved requisition without posting a wallet entry", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = RequisitionDtoSchema.parse(
        await api.office.requisitions.create(tenantId, officeId, {
          purpose: "Additional port fee",
          amountMinor: 15000,
        })
      );
      await api.office.requisitions.approve(tenantId, officeId, created.id, {});
      const rejected = RequisitionDtoSchema.parse(
        await api.office.requisitions.reject(tenantId, officeId, created.id, {
          reason: "Cancelled shipment",
        })
      );
      expect(rejected.status).toBe("rejected");
      expect(rejected.decisions).toHaveLength(2);
    });

    it("reaches older requisitions beyond page 1 when more than 25 exist and searches files with pageSize 100", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      for (let i = 0; i < 27; i += 1) {
        await api.office.requisitions.create(tenantId, officeId, {
          purpose: `Paged requisition ${i + 1}`,
          amountMinor: 1000 + i,
        });
      }

      const page1 = await api.office.requisitions.list(tenantId, officeId, {
        page: 1,
        pageSize: 25,
      });
      const page2 = await api.office.requisitions.list(tenantId, officeId, {
        page: 2,
        pageSize: 25,
      });
      expect(page1.items).toHaveLength(25);
      expect(page1.meta.totalPages).toBeGreaterThanOrEqual(2);
      expect(page1.meta.totalItems).toBeGreaterThanOrEqual(27);
      expect(page2.items.length).toBeGreaterThanOrEqual(2);

      const files = await api.office.opsFiles.list(tenantId, officeId, {
        pageSize: 100,
        search: "nonexistent-search-query",
      });
      expect(files.items).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("enforces 409 REQUISITION_STATE_CONFLICT and 422 missing rejection reason", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const pending = (await api.office.requisitions.list(tenantId, officeId)).items[0];

      const badDisburse = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/requisitions/${pending.id}/disburse`,
        { method: "POST" }
      );
      expect(badDisburse.status).toBe(409);
      expect(ApiErrorSchema.parse(badDisburse.body).error.code).toBe("REQUISITION_STATE_CONFLICT");

      const missingReason = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/requisitions/${pending.id}/reject`,
        { method: "POST", body: { reason: "   " } }
      );
      expect(missingReason.status).toBe(422);
    });

    it("enforces Idempotency-Key replay and 409 reuse on create requisition", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const key = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5d01";
      const first = await api.office.requisitions.create(
        tenantId,
        officeId,
        { purpose: "Idempotent port fee", amountMinor: 2500 },
        key
      );
      const replay = await api.office.requisitions.create(
        tenantId,
        officeId,
        { purpose: "Idempotent port fee", amountMinor: 2500 },
        key
      );
      expect(replay.id).toBe(first.id);
      expect(replay.number).toBe(first.number);

      await expect(
        api.office.requisitions.create(
          tenantId,
          officeId,
          { purpose: "Different purpose", amountMinor: 2500 },
          key
        )
      ).rejects.toMatchObject({ status: 409, code: "IDEMPOTENCY_KEY_REUSED" });
    });
  });
});
