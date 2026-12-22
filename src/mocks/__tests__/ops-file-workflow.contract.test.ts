import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  FileStageDtoSchema,
  FileStageRequiredFieldDtoSchema,
  FileStageTransitionDtoSchema,
  FileWorkflowDtoSchema,
} from "@/contracts";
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

describe("Operational Files Workflow (ops_files) MSW contract", () => {
  describe("happy paths", () => {
    it("creates, updates, reorders, sets transitions & required fields, and retires an unused stage", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const before = FileWorkflowDtoSchema.parse(
        await api.opsFiles.getWorkflow(tenantId, officeId)
      );

      const createdStage = FileStageDtoSchema.parse(
        await api.opsFiles.createStage(tenantId, officeId, {
          key: "customs_hold",
          name: "Customs Hold",
          color: "#9333EA",
        })
      );
      expect(createdStage.key).toBe("customs_hold");

      const renamed = FileStageDtoSchema.parse(
        await api.opsFiles.updateStage(tenantId, officeId, createdStage.id, {
          name: "Customs Inspection Hold",
        })
      );
      expect(renamed.name).toBe("Customs Inspection Hold");

      const reordered = FileStageDtoSchema.array().parse(
        await api.opsFiles.reorderStages(tenantId, officeId, {
          stageIds: [...before.stages.map((s) => s.id), createdStage.id],
        })
      );
      expect(reordered[reordered.length - 1]!.id).toBe(createdStage.id);

      const transitions = FileStageTransitionDtoSchema.array().parse(
        await api.opsFiles.replaceTransitions(tenantId, officeId, {
          transitions: [
            ...before.transitions.map((t) => ({
              fromStageId: t.fromStageId,
              toStageId: t.toStageId,
            })),
            { fromStageId: before.stages[0]!.id, toStageId: createdStage.id },
          ],
        })
      );
      expect(transitions.some((t) => t.toStageId === createdStage.id)).toBe(true);

      const reqFields = FileStageRequiredFieldDtoSchema.array().parse(
        await api.opsFiles.setStageRequiredFields(tenantId, officeId, createdStage.id, {
          fieldKeys: ["clearance_notes"],
        })
      );
      expect(reqFields).toHaveLength(1);

      const retired = FileStageDtoSchema.parse(
        await api.opsFiles.retireStage(tenantId, officeId, createdStage.id)
      );
      expect(retired.retiredAt).not.toBeNull();
    });
  });

  describe("edge cases", () => {
    it("allows replacing transitions with an empty list", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const cleared = FileStageTransitionDtoSchema.array().parse(
        await api.opsFiles.replaceTransitions(tenantId, officeId, { transitions: [] })
      );
      expect(cleared).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("returns 409 STAGE_IN_USE when retiring a stage with open files and 409 DUPLICATE_STAGE_KEY on duplicate key", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const wf = await api.opsFiles.getWorkflow(tenantId, officeId);
      const intake = wf.stages.find((s) => s.key === "intake")!;

      try {
        await api.opsFiles.retireStage(tenantId, officeId, intake.id);
        throw new Error("Expected STAGE_IN_USE");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("STAGE_IN_USE");
      }

      try {
        await api.opsFiles.createStage(tenantId, officeId, {
          key: "intake",
          name: "Duplicate Intake",
          color: null,
        });
        throw new Error("Expected DUPLICATE_STAGE_KEY");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("DUPLICATE_STAGE_KEY");
      }
    });
  });
});
