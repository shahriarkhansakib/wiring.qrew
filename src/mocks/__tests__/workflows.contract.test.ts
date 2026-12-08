import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  UuidV7Schema,
  WORKFLOW_ERROR_CODES,
  WorkflowDetailDtoSchema,
  WorkflowFolderDtoSchema,
  WorkflowWorkspaceResponseSchema,
} from "@/contracts";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

function newTestUuidV7(seq: number): string {
  const tail = seq.toString(16).padStart(12, "0");
  return `0195a1b2-3c4d-7e8f-8a0b-${tail}`;
}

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

describe("workflows contract", () => {
  describe("happy paths", () => {
    it("seeds a published created -> completed workflow per office with UUIDv7 ids, creates folder/workflow, saves graph, and publishes", async () => {
      const officeId = firstOfficeId();
      const workspace = WorkflowWorkspaceResponseSchema.parse(
        await api.offices.workflows.getWorkspace(officeId),
      );

      expect(workspace.folders.length).toBeGreaterThanOrEqual(1);
      for (const folder of workspace.folders) {
        expect(UuidV7Schema.safeParse(folder.id).success).toBe(true);
        expect(UuidV7Schema.safeParse(folder.officeId).success).toBe(true);
      }

      const defaultWf = workspace.workflows.find(
        (w) =>
          w.published &&
          w.states.some((s) => s.key === "created" && s.type === "initial") &&
          w.states.some((s) => s.key === "completed" && s.type === "final"),
      );
      expect(defaultWf).toBeDefined();
      expect(defaultWf?.publishedVersionId).toBeTruthy();
      expect(defaultWf?.versions).toHaveLength(1);
      expect(defaultWf?.versions[0]?.id).toBe(defaultWf?.publishedVersionId);

      // Default QrewFlow workflowVersionId matches seeded OfficeFile workflowVersionId
      const files = await api.office.files.list(officeId);
      expect(files.items[0]?.workflowId).toBe(defaultWf?.id);
      expect(files.items[0]?.workflowVersionId).toBe(defaultWf?.publishedVersionId);

      const folder = WorkflowFolderDtoSchema.parse(
        await api.offices.workflows.createFolder(officeId, { name: "Operations" }),
      );
      expect(UuidV7Schema.safeParse(folder.id).success).toBe(true);

      const renamedFolder = WorkflowFolderDtoSchema.parse(
        await api.offices.workflows.renameFolder(officeId, folder.id, "Port Operations"),
      );
      expect(renamedFolder.name).toBe("Port Operations");

      const created = WorkflowDetailDtoSchema.parse(
        await api.offices.workflows.createWorkflow(officeId, {
          folderId: folder.id,
          name: "Fulfillment",
        }),
      );
      expect(UuidV7Schema.safeParse(created.id).success).toBe(true);
      expect(created.published).toBe(false);
      expect(created.publishedVersionId).toBeNull();
      expect(created.versions).toEqual([]);

      const startId = newTestUuidV7(1);
      const doneId = newTestUuidV7(2);
      const transitionId = newTestUuidV7(3);

      const saved = WorkflowDetailDtoSchema.parse(
        await api.offices.workflows.saveGraph(officeId, created.id, {
          states: [
            {
              id: startId,
              key: "start",
              label: "Start",
              type: "initial",
              onEnterEvent: "",
              positionX: 0,
              positionY: 0,
            },
            {
              id: doneId,
              key: "done",
              label: "Done",
              type: "final",
              onEnterEvent: "",
              positionX: 0,
              positionY: 160,
            },
          ],
          transitions: [
            {
              id: transitionId,
              sourceStateId: startId,
              targetStateId: doneId,
              label: "Complete",
              triggerType: "manual",
              allowedRoles: ["office_manager"],
              event: "",
            },
          ],
        }),
      );
      expect(saved.stateCount).toBe(2);

      const published = WorkflowDetailDtoSchema.parse(
        await api.offices.workflows.publishWorkflow(officeId, created.id),
      );
      expect(published.published).toBe(true);
      expect(published.version).toBe("1.0");
      expect(published.publishedVersionId).toBeTruthy();
      expect(published.versions).toHaveLength(1);
      expect(published.versions[0]?.id).toBe(published.publishedVersionId);

      // Published version is usable by Office Files (#58)
      const pinnedFile = await api.office.files.create(officeId, {
        fileCode: "FILE-WF-1",
        title: "Pinned To New Workflow",
        workflowId: published.id,
        workflowVersionId: published.publishedVersionId,
      });
      expect(pinnedFile.stageKey).toBe("start");
      const advanced = await api.office.files.advanceStage(officeId, pinnedFile.id, {
        targetStageKey: "done",
      });
      expect(advanced.stageKey).toBe("done");
      expect(advanced.isTerminalStage).toBe(true);

      // Delete workflow, then delete now-empty folder
      await api.offices.workflows.deleteWorkflow(officeId, created.id);
      await api.offices.workflows.deleteFolder(officeId, folder.id);
      const afterDelete = await api.offices.workflows.getWorkspace(officeId);
      expect(afterDelete.folders.some((f) => f.id === folder.id)).toBe(false);
    });

    it("renaming or moving a published workflow never unpublishes it or bumps its version", async () => {
      const officeId = firstOfficeId();
      const workspace = await api.offices.workflows.getWorkspace(officeId);
      const targetFolder = await api.offices.workflows.createFolder(officeId, { name: "Archive" });
      const publishedWf = workspace.workflows.find((w) => w.published)!;

      const renamed = WorkflowDetailDtoSchema.parse(
        await api.offices.workflows.updateWorkflow(officeId, publishedWf.id, {
          name: "Renamed Published Workflow",
        }),
      );
      expect(renamed.name).toBe("Renamed Published Workflow");
      expect(renamed.published).toBe(true);
      expect(renamed.version).toBe("1.0");
      expect(renamed.publishedVersionId).toBe(publishedWf.publishedVersionId);

      const moved = WorkflowDetailDtoSchema.parse(
        await api.offices.workflows.updateWorkflow(officeId, publishedWf.id, {
          folderId: targetFolder.id,
        }),
      );
      expect(moved.folderId).toBe(targetFolder.id);
      expect(moved.published).toBe(true);
      expect(moved.version).toBe("1.0");
      expect(moved.publishedVersionId).toBe(publishedWf.publishedVersionId);
    });
  });

  describe("edge cases", () => {
    it("isolates workflows per office, persists in DataStore, and keeps published versions immutable when editing graph", async () => {
      const office1 = firstOfficeId();
      const office2 = secondOfficeId();

      const folder = await api.offices.workflows.createFolder(office1, { name: "Office 1 Only" });
      const s1 = newTestUuidV7(11);
      const s2 = newTestUuidV7(12);
      const t1 = newTestUuidV7(13);

      const wf = await api.offices.workflows.createWorkflow(office1, {
        folderId: folder.id,
        name: "Versioned Flow",
        states: [
          {
            id: s1,
            key: "init",
            label: "Init",
            type: "initial",
            onEnterEvent: "",
            positionX: 0,
            positionY: 0,
          },
          {
            id: s2,
            key: "end",
            label: "End",
            type: "final",
            onEnterEvent: "",
            positionX: 0,
            positionY: 120,
          },
        ],
        transitions: [
          {
            id: t1,
            sourceStateId: s1,
            targetStateId: s2,
            label: "Finish",
            triggerType: "manual",
            allowedRoles: ["office_manager"],
            event: "",
          },
        ],
      });

      const publishedV1 = await api.offices.workflows.publishWorkflow(office1, wf.id);
      const frozenVersionId = publishedV1.publishedVersionId!;
      expect(publishedV1.versions).toHaveLength(1);

      // Editing the graph moves working draft to 1.1 while v1.0 remains frozen & immutable
      const s3 = newTestUuidV7(14);
      const draftV11 = await api.offices.workflows.saveGraph(office1, wf.id, {
        states: [
          {
            id: s1,
            key: "init",
            label: "Init",
            type: "initial",
            onEnterEvent: "",
            positionX: 0,
            positionY: 0,
          },
          {
            id: s3,
            key: "review",
            label: "Review",
            type: "intermediate",
            onEnterEvent: "",
            positionX: 0,
            positionY: 100,
          },
          {
            id: s2,
            key: "end",
            label: "End",
            type: "final",
            onEnterEvent: "",
            positionX: 0,
            positionY: 200,
          },
        ],
        transitions: [
          {
            id: newTestUuidV7(15),
            sourceStateId: s1,
            targetStateId: s3,
            label: "Submit",
            triggerType: "manual",
            allowedRoles: ["staff"],
            event: "",
          },
          {
            id: newTestUuidV7(16),
            sourceStateId: s3,
            targetStateId: s2,
            label: "Approve",
            triggerType: "manual",
            allowedRoles: ["office_manager"],
            event: "",
          },
        ],
      });

      expect(draftV11.published).toBe(false);
      expect(draftV11.version).toBe("1.1");
      expect(draftV11.publishedVersionId).toBe(frozenVersionId);
      expect(draftV11.versions).toHaveLength(1);
      expect(draftV11.versions[0]?.states).toHaveLength(2);
      expect(draftV11.versions[0]?.version).toBe("1.0");

      // Re-publishing creates v1.1 alongside frozen v1.0
      const publishedV11 = await api.offices.workflows.publishWorkflow(office1, wf.id);
      expect(publishedV11.published).toBe(true);
      expect(publishedV11.versions).toHaveLength(2);
      expect(publishedV11.versions[0]?.id).toBe(frozenVersionId);
      expect(publishedV11.versions[0]?.states).toHaveLength(2);
      expect(publishedV11.versions[1]?.id).toBe(publishedV11.publishedVersionId);
      expect(publishedV11.versions[1]?.states).toHaveLength(3);

      // State is persisted in DataStore
      const store = getStore();
      expect(
        store.data.workflowWorkspaces?.[office1]?.workflows.some((item) => item.id === wf.id),
      ).toBe(true);

      // Office isolation
      const office2Workspace = await api.offices.workflows.getWorkspace(office2);
      expect(office2Workspace.workflows.some((item) => item.id === wf.id)).toBe(false);
    });

    it("returns an empty workspace when mock_empty=1 is active", async () => {
      const officeId = firstOfficeId();
      setMockControls({ empty: true });
      const empty = WorkflowWorkspaceResponseSchema.parse(
        await api.offices.workflows.getWorkspace(officeId),
      );
      expect(empty.folders).toEqual([]);
      expect(empty.workflows).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR in standard ApiErrorSchema envelope when publish rules fail", async () => {
      const officeId = firstOfficeId();
      const workspace = await api.offices.workflows.getWorkspace(officeId);
      const folderId = workspace.folders[0]!.id;
      const s1 = newTestUuidV7(21);
      const s2 = newTestUuidV7(22);

      const wf = await api.offices.workflows.createWorkflow(officeId, {
        folderId,
        name: "Broken",
        states: [
          {
            id: s1,
            key: "dup",
            label: "One",
            type: "intermediate",
            onEnterEvent: "",
            positionX: 0,
            positionY: 0,
          },
          {
            id: s2,
            key: "dup",
            label: "Two",
            type: "intermediate",
            onEnterEvent: "",
            positionX: 0,
            positionY: 100,
          },
        ],
        transitions: [
          {
            id: newTestUuidV7(23),
            sourceStateId: s1,
            targetStateId: newTestUuidV7(99),
            label: "Bad",
            triggerType: "manual",
            allowedRoles: ["staff"],
            event: "",
          },
        ],
      });

      const publishRes = await rawRequest(`/offices/${officeId}/workflows/${wf.id}/publish`, {
        method: "POST",
      });
      expect(publishRes.status).toBe(422);
      const parsed = ApiErrorSchema.parse(publishRes.body);
      expect(parsed.error.code).toBe(WORKFLOW_ERROR_CODES.validationError);
      expect(parsed.error.details?.length).toBeGreaterThanOrEqual(3);
    });

    it("returns 404 OFFICE_NOT_FOUND for unknown officeId and 422 VALIDATION_ERROR for non-UUIDv7 officeId", async () => {
      const unknownOffice = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/workflows`);
      expect(unknownOffice.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownOffice.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.officeNotFound,
      );

      const malformedOffice = await rawRequest(`/offices/not-a-uuid/workflows`);
      expect(malformedOffice.status).toBe(422);
      expect(ApiErrorSchema.parse(malformedOffice.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.validationError,
      );
    });

    it("returns 409 FOLDER_NOT_EMPTY when deleting a folder with workflows or child folders", async () => {
      const officeId = firstOfficeId();
      const parentFolder = await api.offices.workflows.createFolder(officeId, {
        name: "Parent With Child",
      });
      const childFolder = await api.offices.workflows.createFolder(officeId, {
        name: "Child Folder",
        parentId: parentFolder.id,
      });

      // Deleting parent while child folder exists -> 409 FOLDER_NOT_EMPTY
      const deleteWithChild = await rawRequest(
        `/offices/${officeId}/workflow-folders/${parentFolder.id}`,
        { method: "DELETE" },
      );
      expect(deleteWithChild.status).toBe(409);
      expect(ApiErrorSchema.parse(deleteWithChild.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotEmpty,
      );

      // Put a workflow in childFolder and try deleting childFolder -> 409 FOLDER_NOT_EMPTY
      await api.offices.workflows.createWorkflow(officeId, {
        folderId: childFolder.id,
        name: "Blocking Workflow",
      });
      const deleteWithWorkflow = await rawRequest(
        `/offices/${officeId}/workflow-folders/${childFolder.id}`,
        { method: "DELETE" },
      );
      expect(deleteWithWorkflow.status).toBe(409);
      expect(ApiErrorSchema.parse(deleteWithWorkflow.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotEmpty,
      );
    });

    it("returns 404 FOLDER_NOT_FOUND and 404 WORKFLOW_NOT_FOUND for unknown ids", async () => {
      const officeId = firstOfficeId();
      const workspace = await api.offices.workflows.getWorkspace(officeId);
      const existingWf = workspace.workflows[0]!;

      const createWithMissingFolder = await rawRequest(`/offices/${officeId}/workflows`, {
        method: "POST",
        body: { folderId: UNKNOWN_UUID_V7, name: "Orphan Workflow" },
      });
      expect(createWithMissingFolder.status).toBe(404);
      expect(ApiErrorSchema.parse(createWithMissingFolder.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotFound,
      );

      const moveToMissingFolder = await rawRequest(
        `/offices/${officeId}/workflows/${existingWf.id}`,
        {
          method: "PATCH",
          body: { folderId: UNKNOWN_UUID_V7 },
        },
      );
      expect(moveToMissingFolder.status).toBe(404);
      expect(ApiErrorSchema.parse(moveToMissingFolder.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotFound,
      );

      const createChildWithMissingParent = await rawRequest(
        `/offices/${officeId}/workflow-folders`,
        {
          method: "POST",
          body: { name: "Orphan Folder", parentId: UNKNOWN_UUID_V7 },
        },
      );
      expect(createChildWithMissingParent.status).toBe(404);
      expect(ApiErrorSchema.parse(createChildWithMissingParent.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotFound,
      );

      const deleteMissingFolder = await rawRequest(
        `/offices/${officeId}/workflow-folders/${UNKNOWN_UUID_V7}`,
        { method: "DELETE" },
      );
      expect(deleteMissingFolder.status).toBe(404);
      expect(ApiErrorSchema.parse(deleteMissingFolder.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.folderNotFound,
      );

      const getMissingWf = await rawRequest(`/offices/${officeId}/workflows/${UNKNOWN_UUID_V7}`);
      expect(getMissingWf.status).toBe(404);
      expect(ApiErrorSchema.parse(getMissingWf.body).error.code).toBe(
        WORKFLOW_ERROR_CODES.workflowNotFound,
      );
    });
  });
});
