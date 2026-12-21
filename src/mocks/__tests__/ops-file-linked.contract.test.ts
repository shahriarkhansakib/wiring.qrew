import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  FileDtoSchema,
  FileListDtoSchema,
  FileStageHistoryListDtoSchema,
  PaymentListDtoSchema,
} from "@/contracts";
import { ExpenseListDtoSchema, RequisitionListDtoSchema } from "@/contracts/qrew1/wallets";
import { setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const office = store.getOfficesByTenant(tenant.id)[0];
    if (office) return { tenantId: tenant.id, officeId: office.id };
  }
  throw new Error("Expected at least one seeded tenant and office");
}

describe("Operational Files Lifecycle & Linked Records MSW contract", () => {
  describe("happy paths", () => {
    it("completes, cancels, archives, and reads stage history & linked records", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const list = FileListDtoSchema.parse(
        await api.opsFiles.listFiles(tenantId, officeId, { lifecycle: "open" })
      );
      const firstOpen = list.items[0]!;

      FileStageHistoryListDtoSchema.parse(
        await api.opsFiles.listFileHistory(tenantId, officeId, firstOpen.id)
      );
      ExpenseListDtoSchema.parse(
        await api.opsFiles.listFileExpenses(tenantId, officeId, { fileId: firstOpen.id })
      );
      RequisitionListDtoSchema.parse(
        await api.opsFiles.listFileRequisitions(tenantId, officeId, { fileId: firstOpen.id })
      );
      PaymentListDtoSchema.parse(
        await api.opsFiles.listFilePayments(tenantId, officeId, { fileId: firstOpen.id })
      );

      const completed = FileDtoSchema.parse(
        await api.opsFiles.completeFile(tenantId, officeId, firstOpen.id)
      );
      expect(completed.lifecycle).toBe("completed");
      const archived = FileDtoSchema.parse(
        await api.opsFiles.archiveFile(tenantId, officeId, firstOpen.id)
      );
      expect(archived.archivedAt).not.toBeNull();
    });
  });

  describe("edge cases", () => {
    it("cancels an open file", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = await api.opsFiles.createFile(tenantId, officeId, {
        title: "Cancel Target",
        clientId: null,
        fields: {},
      });
      const cancelled = FileDtoSchema.parse(
        await api.opsFiles.cancelFile(tenantId, officeId, created.id)
      );
      expect(cancelled.lifecycle).toBe("cancelled");
    });
  });

  describe("error cases", () => {
    it("rejects archiving an open file with 409 INVALID_LIFECYCLE_TRANSITION", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const created = await api.opsFiles.createFile(tenantId, officeId, {
        title: "Open Archive Target",
        clientId: null,
        fields: {},
      });
      try {
        await api.opsFiles.archiveFile(tenantId, officeId, created.id);
        throw new Error("Expected INVALID_LIFECYCLE_TRANSITION");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("INVALID_LIFECYCLE_TRANSITION");
      }
    });
  });
});
