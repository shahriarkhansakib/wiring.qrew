import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setupServer } from "msw/node";
import { ApiErrorSchema, WorkflowWorkspaceResponseSchema } from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb } from "../db";
import { handlers } from "../handlers";

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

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
    it("lists seeded default workflow, creates folder/workflow, saves graph, and publishes", async () => {
      const [officeId] = getTestOfficeIds();
      const listRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`);
      expect(listRes.status).toBe(200);
      const workspace = WorkflowWorkspaceResponseSchema.parse(await listRes.json());
      const defaultWf = workspace.workflows.find((w) => w.name === "Default Workflow");
      expect(defaultWf?.published).toBe(true);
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
    });
  });

  describe("edge", () => {
    it("isolates workflows per office, preserves published state on rename, and bumps draft on graph save", async () => {
      const [office1, office2] = getTestOfficeIds();
      const wsRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows`);
      const ws = WorkflowWorkspaceResponseSchema.parse(await wsRes.json());
      const folderId = ws.folders[0].id;

      const s1 = uuidV7();
      const s2 = uuidV7();
      const createRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderId,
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

      const renameRes = await fetch(`http://localhost/api/v1/offices/${office1}/workflows/${wf.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Only Office 1 Renamed" }),
      });
      const renamed = await renameRes.json();
      expect(renamed.published).toBe(true);
      expect(renamed.version).toBe("1.0");

      const graphRes = await fetch(
        `http://localhost/api/v1/offices/${office1}/workflows/${wf.id}/graph`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            states: renamed.states,
            transitions: renamed.transitions,
          }),
        },
      );
      const drafted = await graphRes.json();
      expect(drafted.published).toBe(false);
      expect(drafted.version).toBe("1.1");

      const otherOfficeRes = await fetch(`http://localhost/api/v1/offices/${office2}/workflows`);
      const otherWorkspace = await otherOfficeRes.json();
      expect(otherWorkspace.workflows.some((item: { id: string }) => item.id === wf.id)).toBe(false);
    });
  });

  describe("error", () => {
    it("returns 422 VALIDATION_ERROR envelope with details[] when publish rules fail", async () => {
      const [officeId] = getTestOfficeIds();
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

      const publishRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${wf.id}/publish`,
        { method: "POST" },
      );
      expect(publishRes.status).toBe(422);
      const body = ApiErrorSchema.parse(await publishRes.json());
      expect(body.error.code).toBe("VALIDATION_ERROR");
      expect(body.error.details?.length).toBeGreaterThanOrEqual(3);
    });

    it("returns 404 for unknown office, workflow, or folder, and 409 for non-empty folder delete", async () => {
      const [officeId] = getTestOfficeIds();
      const unknownOfficeId = uuidV7();
      const unknownOfficeRes = await fetch(
        `http://localhost/api/v1/offices/${unknownOfficeId}/workflows`,
      );
      expect(unknownOfficeRes.status).toBe(404);
      expect(ApiErrorSchema.parse(await unknownOfficeRes.json()).error.code).toBe(
        "OFFICE_NOT_FOUND",
      );

      const unknownFolderCreate = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId: uuidV7(), name: "Orphan" }),
        },
      );
      expect(unknownFolderCreate.status).toBe(404);
      expect(ApiErrorSchema.parse(await unknownFolderCreate.json()).error.code).toBe(
        "FOLDER_NOT_FOUND",
      );

      const wsRes = await fetch(`http://localhost/api/v1/offices/${officeId}/workflows`);
      const ws = WorkflowWorkspaceResponseSchema.parse(await wsRes.json());
      const nonEmptyDelete = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflow-folders/${ws.folders[0].id}`,
        { method: "DELETE" },
      );
      expect(nonEmptyDelete.status).toBe(409);
      expect(ApiErrorSchema.parse(await nonEmptyDelete.json()).error.code).toBe("FOLDER_NOT_EMPTY");

      const missingWfRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflows/${uuidV7()}`,
      );
      expect(missingWfRes.status).toBe(404);

      const missingFolderRes = await fetch(
        `http://localhost/api/v1/offices/${officeId}/workflow-folders/${uuidV7()}`,
        { method: "DELETE" },
      );
      expect(missingFolderRes.status).toBe(404);
    });
  });
});
