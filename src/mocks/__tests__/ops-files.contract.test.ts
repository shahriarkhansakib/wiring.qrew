import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  FileDtoSchema,
  FileListDtoSchema,
  FileStageDtoSchema,
  FileStageHistoryListDtoSchema,
  FileStageRequiredFieldDtoSchema,
  FileStageTransitionDtoSchema,
  FileWorkflowDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function firstTenantAndOffice(): { tenantId: string; officeId: string } {
  const store = getStore();
  for (const tenant of store.getTenants()) {
    const office = store.getOfficesByTenant(tenant.id)[0];
    if (office) return { tenantId: tenant.id, officeId: office.id };
  }
  throw new Error("Expected at least one seeded tenant and office");
}

describe("Operational Files (ops_files) MSW contract", () => {
  describe("happy paths", () => {
    it("creates a file, reads detail, updates, moves stage with required field, completes, archives, and reads history & linked records", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();

      const workflow = FileWorkflowDtoSchema.parse(
        await api.opsFiles.getWorkflow(tenantId, officeId)
      );
      expect(workflow.stages.length).toBeGreaterThanOrEqual(4);
      const intake = workflow.stages.find((s) => s.key === "intake")!;
      const inProgress = workflow.stages.find((s) => s.key === "in_progress")!;
      const review = workflow.stages.find((s) => s.key === "review")!;

      const list = FileListDtoSchema.parse(
        await api.opsFiles.listFiles(tenantId, officeId, { lifecycle: "open" })
      );
      expect(list.items.length).toBeGreaterThan(0);

      const created = FileDtoSchema.parse(
        await api.opsFiles.createFile(tenantId, officeId, {
          title: "New Vessel Clearance",
          clientId: null,
          stageId: intake.id,
          fields: { priority: "Express" },
        })
      );
      expect(created.stageId).toBe(intake.id);
      expect(created.lifecycle).toBe("open");

      const detail = FileDtoSchema.parse(
        await api.opsFiles.getFile(tenantId, officeId, created.id)
      );
      expect(detail.id).toBe(created.id);

      const updated = FileDtoSchema.parse(
        await api.opsFiles.updateFile(tenantId, officeId, created.id, {
          title: "Updated Vessel Clearance",
        })
      );
      expect(updated.title).toBe("Updated Vessel Clearance");

      const movedToProgress = FileDtoSchema.parse(
        await api.opsFiles.moveFileStage(tenantId, officeId, created.id, {
          toStageId: inProgress.id,
          note: "Starting work",
        })
      );
      expect(movedToProgress.stageId).toBe(inProgress.id);

      const movedToReview = FileDtoSchema.parse(
        await api.opsFiles.moveFileStage(tenantId, officeId, created.id, {
          toStageId: review.id,
          fields: { reference_code: "REF-246" },
        })
      );
      expect(movedToReview.stageId).toBe(review.id);
      expect(movedToReview.fields.reference_code).toBe("REF-246");

      const history = FileStageHistoryListDtoSchema.parse(
        await api.opsFiles.listFileHistory(tenantId, officeId, created.id)
      );
      expect(history.items).toHaveLength(3);

      const completed = FileDtoSchema.parse(
        await api.opsFiles.completeFile(tenantId, officeId, created.id)
      );
      expect(completed.lifecycle).toBe("completed");
      expect(completed.completedAt).not.toBeNull();

      const archived = FileDtoSchema.parse(
        await api.opsFiles.archiveFile(tenantId, officeId, created.id)
      );
      expect(archived.archivedAt).not.toBeNull();
    });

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
    it("hides archived files by default and returns them when lifecycle=archived or includeArchived=true", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const defaultList = FileListDtoSchema.parse(
        await api.opsFiles.listFiles(tenantId, officeId)
      );
      expect(defaultList.items.every((f) => f.archivedAt === null)).toBe(true);

      const archivedOnly = FileListDtoSchema.parse(
        await api.opsFiles.listFiles(tenantId, officeId, { lifecycle: "archived" })
      );
      expect(archivedOnly.items.length).toBeGreaterThan(0);
      expect(archivedOnly.items.every((f) => f.archivedAt !== null)).toBe(true);

      const cancelledOpen = FileDtoSchema.parse(
        await api.opsFiles.createFile(tenantId, officeId, {
          title: "To Cancel",
          clientId: null,
          fields: {},
        })
      );
      const cancelled = FileDtoSchema.parse(
        await api.opsFiles.cancelFile(tenantId, officeId, cancelledOpen.id)
      );
      expect(cancelled.lifecycle).toBe("cancelled");
    });
  });

  describe("error cases", () => {
    it("returns 422 REQUIRED_FOR_STAGE when moving to a stage without its required fields", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const workflow = await api.opsFiles.getWorkflow(tenantId, officeId);
      const inProgress = workflow.stages.find((s) => s.key === "in_progress")!;
      const review = workflow.stages.find((s) => s.key === "review")!;

      const file = await api.opsFiles.createFile(tenantId, officeId, {
        title: "Missing Req Field File",
        clientId: null,
        stageId: inProgress.id,
        fields: {},
      });

      const res = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/files/${file.id}/move-stage`,
        {
          method: "POST",
          body: { toStageId: review.id },
        }
      );
      expect(res.status).toBe(422);
      const errBody = ApiErrorSchema.parse(res.body);
      expect(errBody.error.code).toBe("VALIDATION_ERROR");
      expect(errBody.error.details?.[0]?.field).toBe("reference_code");
      expect(errBody.error.details?.[0]?.code).toBe("REQUIRED_FOR_STAGE");
    });

    it("returns 409 INVALID_STAGE_TRANSITION, 409 INVALID_LIFECYCLE_TRANSITION, and 409 STAGE_IN_USE", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const workflow = await api.opsFiles.getWorkflow(tenantId, officeId);
      const intake = workflow.stages.find((s) => s.key === "intake")!;
      const ready = workflow.stages.find((s) => s.key === "ready_to_close")!;

      const file = await api.opsFiles.createFile(tenantId, officeId, {
        title: "Transition Guard File",
        clientId: null,
        stageId: intake.id,
        fields: {},
      });

      try {
        await api.opsFiles.moveFileStage(tenantId, officeId, file.id, { toStageId: ready.id });
        throw new Error("Expected INVALID_STAGE_TRANSITION");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("INVALID_STAGE_TRANSITION");
      }

      try {
        await api.opsFiles.archiveFile(tenantId, officeId, file.id);
        throw new Error("Expected INVALID_LIFECYCLE_TRANSITION");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("INVALID_LIFECYCLE_TRANSITION");
      }

      try {
        await api.opsFiles.retireStage(tenantId, officeId, intake.id);
        throw new Error("Expected STAGE_IN_USE");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) expect(err.code).toBe("STAGE_IN_USE");
      }
    });

    it("rejects unknown or retired custom field keys with 422 while allowing edits/moves that omit retired keys", async () => {
      const { tenantId, officeId } = firstTenantAndOffice();
      const workflow = await api.opsFiles.getWorkflow(tenantId, officeId);
      const intake = workflow.stages.find((s) => s.key === "intake")!;
      const inProgress = workflow.stages.find((s) => s.key === "in_progress")!;

      const file = await api.opsFiles.createFile(tenantId, officeId, {
        title: "Retired Field File",
        clientId: null,
        stageId: intake.id,
        fields: { priority: "Express" },
      });

      const defs = await api.commerce.listFieldDefinitions(tenantId, officeId, "file");
      const priorityDef = defs.find((d) => d.key === "priority")!;
      await api.commerce.retireFieldDefinition(tenantId, officeId, priorityDef.id);

      // Sending retired key on update -> 422
      const resPatch = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/files/${file.id}`,
        {
          method: "PATCH",
          body: { fields: { priority: "Standard" } },
        }
      );
      expect(resPatch.status).toBe(422);

      // Sending unknown key on move-stage -> 422
      const resMove = await rawRequest(
        `/tenants/${tenantId}/offices/${officeId}/files/${file.id}/move-stage`,
        {
          method: "POST",
          body: { toStageId: inProgress.id, fields: { bogus_key: "x" } },
        }
      );
      expect(resMove.status).toBe(422);

      // Editing & moving stage without re-sending the retired key succeeds
      const updated = FileDtoSchema.parse(
        await api.opsFiles.updateFile(tenantId, officeId, file.id, {
          title: "Retired Field File Updated",
          fields: { reference_code: "REF-999" },
        })
      );
      expect(updated.title).toBe("Retired Field File Updated");

      const moved = FileDtoSchema.parse(
        await api.opsFiles.moveFileStage(tenantId, officeId, file.id, {
          toStageId: inProgress.id,
        })
      );
      expect(moved.stageId).toBe(inProgress.id);
    });
  });
});
