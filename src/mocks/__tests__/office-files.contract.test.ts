import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ERROR_CODES,
  OfficeFileDtoSchema,
  PaginatedOfficeFilesResponseSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

function seededOffices() {
  const store = getStore();
  return store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id));
}

function firstOfficeId(): string {
  const office = seededOffices()[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

function secondOfficeId(): string {
  const office = seededOffices()[1];
  if (!office) throw new Error("Expected at least two seeded offices");
  return office.id;
}

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Files MSW contract", () => {
  describe("happy paths", () => {
    it("lists, gets, creates, updates, advances stage, and archives/unarchives a file", async () => {
      const officeId = firstOfficeId();
      const listed = PaginatedOfficeFilesResponseSchema.parse(await api.office.files.list(officeId));
      expect(listed.items.length).toBeGreaterThan(0);

      const created = OfficeFileDtoSchema.parse(
        await api.office.files.create(officeId, {
          fileCode: "FILE-9001",
          title: "MV Padma Import",
          fields: {},
        })
      );
      expect(created.stageKey).toBe("created");
      expect(created.workflowVersionId).toBeTruthy();

      const fetched = OfficeFileDtoSchema.parse(await api.office.files.get(officeId, created.id));
      expect(fetched.id).toBe(created.id);

      const updated = OfficeFileDtoSchema.parse(
        await api.office.files.update(officeId, created.id, { title: "MV Padma Updated" })
      );
      expect(updated.title).toBe("MV Padma Updated");

      const advanced = OfficeFileDtoSchema.parse(
        await api.office.files.advanceStage(officeId, created.id, { targetStageKey: "completed" })
      );
      expect(advanced.stageKey).toBe("completed");
      expect(advanced.isTerminalStage).toBe(true);

      const archived = OfficeFileDtoSchema.parse(
        await api.office.files.archive(officeId, created.id, { archived: true })
      );
      expect(archived.lifecycleStatus).toBe("archived");
      expect(archived.archivedAt).not.toBeNull();

      const unarchived = OfficeFileDtoSchema.parse(
        await api.office.files.archive(officeId, created.id, { archived: false })
      );
      expect(unarchived.lifecycleStatus).toBe("active");
      expect(unarchived.archivedAt).toBeNull();
    });
  });

  describe("error cases", () => {
    it("returns 404 for unknown officeId and cross-office fileId", async () => {
      const officeA = firstOfficeId();
      const officeB = secondOfficeId();

      const unknownOffice = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/files`);
      expect(unknownOffice.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownOffice.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );

      const listA = await api.office.files.list(officeA);
      const crossOffice = await rawRequest(`/offices/${officeB}/files/${listA.items[0].id}`);
      expect(crossOffice.status).toBe(404);
      expect(ApiErrorSchema.parse(crossOffice.body).error.code).toBe(
        OFFICE_ERROR_CODES.fileNotFound
      );
    });

    it("returns 422 VALIDATION_ERROR with details[] for unknown configured fields", async () => {
      const officeId = firstOfficeId();
      const res = await rawRequest(`/offices/${officeId}/files`, {
        method: "POST",
        body: {
          fileCode: "FILE-BAD",
          title: "Bad Fields",
          fields: { unknown_col: "oops" },
        },
      });
      expect(res.status).toBe(422);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
      expect(err.error.details?.some((d) => d.field === "fields.unknown_col")).toBe(true);
    });

    it("returns 409 OFFICE_RECORD_ARCHIVED when patching or stage-advancing an archived file", async () => {
      const officeId = firstOfficeId();
      const created = await api.office.files.create(officeId, {
        fileCode: "FILE-ARCH",
        title: "To Archive",
      });
      await api.office.files.archive(officeId, created.id, { archived: true });

      const patchRes = await rawRequest(`/offices/${officeId}/files/${created.id}`, {
        method: "PATCH",
        body: { title: "Blocked" },
      });
      expect(patchRes.status).toBe(409);
      expect(ApiErrorSchema.parse(patchRes.body).error.code).toBe(
        OFFICE_ERROR_CODES.recordArchived
      );

      const stageRes = await rawRequest(`/offices/${officeId}/files/${created.id}/stage`, {
        method: "POST",
        body: { targetStageKey: "completed" },
      });
      expect(stageRes.status).toBe(409);
      expect(ApiErrorSchema.parse(stageRes.body).error.code).toBe(
        OFFICE_ERROR_CODES.recordArchived
      );
    });

    it("distinguishes 422 unknown stageKey from 409 OFFICE_FILE_STAGE_INVALID unreachable stage", async () => {
      const officeId = firstOfficeId();
      const created = await api.office.files.create(officeId, {
        fileCode: "FILE-WF",
        title: "Workflow Test",
      });

      const unknownStage = await rawRequest(`/offices/${officeId}/files/${created.id}/stage`, {
        method: "POST",
        body: { targetStageKey: "nonexistent_stage" },
      });
      expect(unknownStage.status).toBe(422);
      const err422 = ApiErrorSchema.parse(unknownStage.body);
      expect(err422.error.code).toBe("VALIDATION_ERROR");
      expect(err422.error.details?.[0]?.field).toBe("targetStageKey");

      await api.office.files.advanceStage(officeId, created.id, { targetStageKey: "completed" });
      const unreachable = await rawRequest(`/offices/${officeId}/files/${created.id}/stage`, {
        method: "POST",
        body: { targetStageKey: "created" },
      });
      expect(unreachable.status).toBe(409);
      expect(ApiErrorSchema.parse(unreachable.body).error.code).toBe(
        OFFICE_ERROR_CODES.fileStageInvalid
      );
    });
  });
});
