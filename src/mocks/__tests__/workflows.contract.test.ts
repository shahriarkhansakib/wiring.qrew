import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setupServer } from "msw/node";
import { WorkflowWorkspaceResponseSchema } from "@/contracts";
import { handlers } from "../handlers";

const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("workflows contract", () => {
  describe("happy", () => {
    it("lists office-scoped workspace, creates folder/workflow, saves graph, and publishes", async () => {
      const listRes = await fetch("http://localhost/api/v1/offices/off_a/workflows");
      expect(listRes.status).toBe(200);
      const workspace = WorkflowWorkspaceResponseSchema.parse(await listRes.json());
      expect(workspace.folders.length).toBeGreaterThan(0);
      expect(workspace.workflows.length).toBeGreaterThan(0);

      const folderRes = await fetch("http://localhost/api/v1/offices/off_a/workflow-folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Operations" }),
      });
      expect(folderRes.status).toBe(201);
      const folder = await folderRes.json();

      const createWfRes = await fetch("http://localhost/api/v1/offices/off_a/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: folder.id, name: "Fulfillment" }),
      });
      expect(createWfRes.status).toBe(201);
      const created = await createWfRes.json();

      const saveRes = await fetch(
        `http://localhost/api/v1/offices/off_a/workflows/${created.id}/graph`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            states: [
              {
                id: "s1",
                key: "start",
                label: "Start",
                type: "initial",
                onEnterEvent: "",
                positionX: 0,
                positionY: 0,
              },
              {
                id: "s2",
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
                id: "t1",
                sourceStateId: "s1",
                targetStateId: "s2",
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
        `http://localhost/api/v1/offices/off_a/workflows/${created.id}/publish`,
        { method: "POST" },
      );
      expect(publishRes.status).toBe(200);
      const published = await publishRes.json();
      expect(published.published).toBe(true);
      expect(published.version).toBe("1.0");
    });
  });

  describe("edge", () => {
    it("isolates workflows per office and bumps to a new draft when editing a published workflow", async () => {
      const createRes = await fetch("http://localhost/api/v1/offices/off_iso_1/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderId: "wf_folder_off_iso_1_ecommerce",
          name: "Only Office 1",
          states: [
            {
              id: "a1",
              key: "init",
              label: "Init",
              type: "initial",
              onEnterEvent: "",
              positionX: 0,
              positionY: 0,
            },
            {
              id: "a2",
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

      await fetch(`http://localhost/api/v1/offices/off_iso_1/workflows/${wf.id}/publish`, {
        method: "POST",
      });

      const editRes = await fetch(`http://localhost/api/v1/offices/off_iso_1/workflows/${wf.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Only Office 1 v2" }),
      });
      const edited = await editRes.json();
      expect(edited.published).toBe(false);
      expect(edited.version).toBe("1.1");

      const otherOfficeRes = await fetch("http://localhost/api/v1/offices/off_iso_2/workflows");
      const otherWorkspace = await otherOfficeRes.json();
      expect(otherWorkspace.workflows.some((item: { id: string }) => item.id === wf.id)).toBe(false);
    });
  });

  describe("error", () => {
    it("returns 422 VALIDATION_ERROR with details[] when publish rules fail", async () => {
      const createRes = await fetch("http://localhost/api/v1/offices/off_err/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          folderId: "wf_folder_off_err_ecommerce",
          name: "Broken",
          states: [
            {
              id: "s1",
              key: "dup",
              label: "One",
              type: "intermediate",
              onEnterEvent: "",
              positionX: 0,
              positionY: 0,
            },
            {
              id: "s2",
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
              id: "t1",
              sourceStateId: "s1",
              targetStateId: "missing_state",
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
        `http://localhost/api/v1/offices/off_err/workflows/${wf.id}/publish`,
        { method: "POST" },
      );
      expect(publishRes.status).toBe(422);
      const body = await publishRes.json();
      expect(body.code).toBe("VALIDATION_ERROR");
      expect(Array.isArray(body.details)).toBe(true);
      expect(body.details.length).toBeGreaterThanOrEqual(3);
    });

    it("returns 404 for unknown workflow or folder", async () => {
      const res = await fetch("http://localhost/api/v1/offices/off_err/workflows/wf_missing");
      expect(res.status).toBe(404);

      const folderRes = await fetch(
        "http://localhost/api/v1/offices/off_err/workflow-folders/folder_missing",
        { method: "DELETE" },
      );
      expect(folderRes.status).toBe(404);
    });
  });
});
