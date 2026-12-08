import { describe, expect, it } from "vitest";
import { ApiErrorSchema, WorkflowWorkspaceResponseSchema } from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb } from "../db";
import { setMockControls } from "../inject";
import { setupMockApi } from "./helpers";

setupMockApi();

function getTestOfficeIds(): [string, string] {
  const db = getMockDb();
  const offices = db.getTenants().flatMap((t) => db.getOfficesByTenant(t.id));
  if (offices.length < 2) {
    throw new Error("Expected at least 2 seeded offices in MockDb.");
  }
  return [offices[0].id, offices[1].id];
}

describe("workflows contract", () => {
  describe("happy", () => {
    it("lists seeded default workflow, creates folder/workflow, saves graph, publishes immutable version, and links OfficeFileDto", async () => {
      const [officeId] = getTestOfficeIds();
      const listRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`);
      expect(listRes.status).toBe(200);
      const workspace = WorkflowWorkspaceResponseSchema.parse(await listRes.json());
      const defaultWf = workspace.workflows.find((w) => w.name === "Default Workflow");
      expect(defaultWf?.published).toBe(true);
      expect(defaultWf?.publishedVersionId).toBeTruthy();
      expect(defaultWf?.versions).toHaveLength(1);
      expect(defaultWf?.states.map((s) => s.key)).toEqual(["created", "completed"]);

      const folderRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflow-folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Operations" }),
      });
      expect(folderRes.status).toBe(201);
      const folder = await folderRes.json();

      const createWfRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: folder.id, name: "Fulfillment" }),
      });
      expect(createWfRes.status).toBe(201);
      const created = await createWfRes.json();

      const s1 = uuidV7();
      const s2 = uuidV7();
      const t1 = uuidV7();
      const saveRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${created.id}/graph`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            states: [
              {
                id: s1,
                key: "start",
                label: "Start",
                type: "initial",
                onEnterEvent: "",
                positionX: 0,
                positionY: 0,
              },
              {
                id: s2,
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
                id: t1,
                sourceStateId: s1,
                targetStateId: s2,
                label: "Complete",
                triggerType: "manual",
                allowedRoles: ["office_manager"],
                event: "",
              },
            ],
          }),
        },
      );
      expect(saveRes.status).toBe(200);

      const publishRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${created.id}/publish`,
        { method: "POST" },
      );
      expect(publishRes.status).toBe(200);
      const published = await publishRes.json();
      expect(published.published).toBe(true);
      expect(published.version).toBe("1.0");
      expect(published.publishedVersionId).toBeTruthy();
      expect(published.versions).toHaveLength(1);

      const fileRes = await fetch(`http://localhost/api/v1/offices/${officeId}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileCode: "ORD-101",
          title: "Order #101",
          workflowVersionId: published.publishedVersionId,
        }),
      });
      expect(fileRes.status).toBe(201);
      const fileBody = await fileRes.json();
      expect(fileBody.workflowVersionId).toBe(published.publishedVersionId);
    });
  });

  describe("edge", () => {
    it("isolates offices, preserves published version on move/rename, bumps draft on graph save, and supports ?mock_empty=1", async () => {
      const [office1, office2] = getTestOfficeIds();
      const wsRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows`);
      const ws = WorkflowWorkspaceResponseSchema.parse(await wsRes.json());
      const folder1 = ws.folders[0].id;
      const folder2 = ws.folders[1].id;

      const s1 = uuidV7();
      const s2 = uuidV7();
      const createRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderId: folder1,
          name: "Only Office 1",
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
          transitions: [],
        }),
      });
      const wf = await createRes.json();

      await fetch(`http://localhost/api/v1/offices/${office1}/workflows/${wf.id}/publish`, {
        method: "POST",
      });

      const moveRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows/${wf.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Only Office 1 Moved", folderId: folder2 }),
      });
      const moved = await moveRes.json();
      expect(moved.published).toBe(true);
      expect(moved.version).toBe("1.0");
      expect(moved.folderId).toBe(folder2);
      expect(moved.versions).toHaveLength(1);

      const graphRes = await fetch(
        `http://localhost/api/v1/offices/${office1}/workflows/${wf.id}/graph`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            states: moved.states,
            transitions: moved.transitions,
          }),
        },
      );
      const drafted = await graphRes.json();
      expect(drafted.published).toBe(false);
      expect(drafted.version).toBe("1.1");
      expect(drafted.versions).toHaveLength(1);

      const otherOfficeRes = await fetch(`http://localhost/api/v1/offices/${office2}/workflows`);
      const otherWorkspace = await otherOfficeRes.json();
      expect(otherWorkspace.workflows.some((item: { id: string }) => item.id === wf.id)).toBe(false);

      setMockControls({ empty: true });
      const emptyRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows`);
      expect(emptyRes.status).toBe(200);
      expect(await emptyRes.json()).toEqual({ folders: [], workflows: [] });
      setMockControls({ empty: false });
    });
  });

  describe("error", () => {
    it("returns 422 VALIDATION_ERROR envelope for publish rules, malformed IDs, and empty PATCH", async () => {
      const [officeId] = getTestOfficeIds();
      const badOfficeRes = await fetch("http://localhost/api/v1/offices/not-a-uuid/workflows");
      expect(badOfficeRes.status).toBe(422);
      expect(ApiErrorSchema.parse(await badOfficeRes.json()).error.code).toBe("VALIDATION_ERROR");

      const badWfRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/not-a-uuid`,
      );
      expect(badWfRes.status).toBe(422);
      expect(ApiErrorSchema.parse(await badWfRes.json()).error.code).toBe("VALIDATION_ERROR");

      const wsRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`);
      const ws = WorkflowWorkspaceResponseSchema.parse(await wsRes.json());
      const folderId = ws.folders[0].id;

      const s1 = uuidV7();
      const s2 = uuidV7();
      const t1 = uuidV7();
      const missingStateId = uuidV7();
      const createRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
              id: t1,
              sourceStateId: s1,
              targetStateId: missingStateId,
              label: "Bad",
              triggerType: "manual",
              allowedRoles: ["staff"],
              event: "",
            },
          ],
        }),
      });
      const wf = await createRes.json();

      const emptyPatchRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${wf.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      expect(emptyPatchRes.status).toBe(422);
      expect(ApiErrorSchema.parse(await emptyPatchRes.json()).error.code).toBe("VALIDATION_ERROR");

      const publishRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${wf.id}/publish`,
        { method: "POST" },
      );
      expect(publishRes.status).toBe(422);
      const body = ApiErrorSchema.parse(await publishRes.json());
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.error.details?.length).toBeGreaterThanOrEqual(3);
    });

    it("returns 404 for unknown office/folder/parentId/move-folderId and 409 for non-empty or child-containing folders", async () => {
      const [officeId] = getTestOfficeIds();
      const unknownOfficeRes = await fetch(
        `http://localhost/api/v1/offices/${uuidV7()}/workflows`,
      );
      expect(unknownOfficeRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await unknownOfficeRes.json()).error.code).toBe(
        "OFFICE_NOT_FOUND",
      );

      const badParentRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflow-folders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Sub", parentId: uuidV7() }),
        },
      );
      expect(badParentRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await badParentRes.json()).error.code).toBe("FOLDER_NOT_FOUND");

      const wsRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`);
      const ws = WorkflowWorkspaceResponseSchema.parse(await wsRes.json());
      const wfId = ws.workflows[0].id;

      const badMoveRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${wfId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId: uuidV7() }),
        },
      );
      expect(badMoveRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await badMoveRes.json()).error.code).toBe("FOLDER_NOT_FOUND");

      const parentRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflow-folders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Parent" }),
        },
      );
      const parent = await parentRes.json();

      await fetch(`http://localhost/api/v1/offices/${officeId}/workflow-folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Child", parentId: parent.id }),
      });

      const parentDeleteRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflow-folders/${parent.id}`,
        { method: "DELETE" },
      );
      expect(parentDeleteRes.status).toBe(409);
      expect(ApiErrorSchema.parse(await parentDeleteRes.json()).error.code).toBe("FOLDER_NOT_EMPTY");
    });
  });
});
