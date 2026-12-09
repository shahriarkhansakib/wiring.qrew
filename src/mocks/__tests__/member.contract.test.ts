import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  IsoDateTimeSchema,
  MEMBER_ERROR_CODES,
  MEMBER_TASK_LIMITS,
  MemberActivityListResponseSchema,
  MemberTaskDtoSchema,
  MemberTaskListResponseSchema,
  MemberWorkspaceDtoSchema,
  OfficeDtoSchema,
  TenantPortalSummaryDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { toMemberActivityIsoTimestamp } from "../member-mappers";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Member workspace contracts", () => {
  describe("happy paths", () => {
    it("returns member workspace context with qrew1 tenant and office schemas", async () => {
      const { status, body } = await rawRequest(`/members/${SEED_IDS.user.nusrat}/workspace`);
      expect(status).toBe(200);
      const workspace = MemberWorkspaceDtoSchema.parse(body);
      expect(workspace.member.id).toBe(SEED_IDS.user.nusrat);
      expect(workspace.member.name).toBe("Nusrat Jahan");
      expect(workspace.tenant).not.toBeNull();
      expect(workspace.office).not.toBeNull();
      expect(TenantPortalSummaryDtoSchema.safeParse(workspace.tenant).success).toBe(true);
      expect(OfficeDtoSchema.safeParse(workspace.office).success).toBe(true);
      expect(workspace.assignment?.department?.id).toBe(SEED_IDS.department.chittagongOps);
      expect(workspace.assignment?.department?.code).toBe("OPS");
      expect(workspace.member.status).toBe("active");
      expect(workspace.assignment?.dutyStatus).toBe("On Duty");
      expect("switchableMembers" in workspace).toBe(false);
    });

    it("lists member tasks and activities scoped to the member with ISO 8601 createdAt", async () => {
      const tasksRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`);
      expect(tasksRes.status).toBe(200);
      const tasks = MemberTaskListResponseSchema.parse(tasksRes.body);
      expect(tasks.length).toBeGreaterThanOrEqual(3);
      expect(tasks.every((t) => t.userId === SEED_IDS.user.nusrat)).toBe(true);

      const actRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/activities`);
      expect(actRes.status).toBe(200);
      const activities = MemberActivityListResponseSchema.parse(actRes.body);
      expect(activities.length).toBeGreaterThanOrEqual(1);
      expect(activities.every((a) => a.userId === SEED_IDS.user.nusrat)).toBe(true);
      expect(activities.every((a) => IsoDateTimeSchema.safeParse(a.createdAt).success)).toBe(true);

      const refNow = new Date(2026, 11, 9, 14, 0, 0, 0);
      expect(toMemberActivityIsoTimestamp("Today, 07:54 AM", refNow)).toBe(
        new Date(2026, 11, 9, 7, 54, 0, 0).toISOString(),
      );
      expect(toMemberActivityIsoTimestamp("Yesterday, 03:15 PM", refNow)).toBe(
        new Date(2026, 11, 8, 15, 15, 0, 0).toISOString(),
      );
      expect(toMemberActivityIsoTimestamp("Today, 14:30", refNow)).toBe(
        new Date(2026, 11, 9, 14, 30, 0, 0).toISOString(),
      );
      expect(toMemberActivityIsoTimestamp("2026-10-18T10:00:00.000Z", refNow)).toBe(
        "2026-10-18T10:00:00.000Z",
      );
    });

    it("creates a duty via POST and prepends a matching activity event", async () => {
      const { status, body } = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`, {
        method: "POST",
        body: {
          deptId: SEED_IDS.department.chittagongOps,
          title: "Inspect Berth 7 crane intercoms",
          category: "Inspection",
          priority: "High",
          dueTime: "Today, 05:00 PM",
        },
      });
      expect(status).toBe(201);
      const created = MemberTaskDtoSchema.parse(body);
      expect(created.status).toBe("Pending");
      expect(created.title).toBe("Inspect Berth 7 crane intercoms");

      const tasks = await api.member.listTasks(SEED_IDS.user.nusrat);
      expect(tasks[0].id).toBe(created.id);

      const activities = await api.member.listActivities(SEED_IDS.user.nusrat);
      expect(activities[0].title).toBe("New Task Assigned");
      expect(activities[0].description).toContain("Inspect Berth 7 crane intercoms");
      expect(IsoDateTimeSchema.safeParse(activities[0].createdAt).success).toBe(true);
      expect(activities[0].type).toBe("task");
    });

    it("transitions task status via PATCH and records activity history", async () => {
      const created = await api.member.createTask(SEED_IDS.user.nusrat, {
        deptId: SEED_IDS.department.chittagongOps,
        title: "Verify fire pump pressure gauges",
        category: "Safety",
        priority: "Normal",
        dueTime: "Today, 04:30 PM",
      });

      const doneRes = await rawRequest(
        `/members/${SEED_IDS.user.nusrat}/tasks/${created.id}`,
        {
          method: "PATCH",
          body: { status: "Completed", expectedStatus: "Pending" },
        },
      );
      expect(doneRes.status).toBe(200);
      const done = MemberTaskDtoSchema.parse(doneRes.body);
      expect(done.status).toBe("Completed");

      const reopened = await api.member.updateTaskStatus(SEED_IDS.user.nusrat, created.id, {
        status: "In Progress",
        expectedStatus: "Completed",
      });
      expect(reopened.status).toBe("In Progress");

      const activities = await api.member.listActivities(SEED_IDS.user.nusrat);
      expect(activities[0].title).toBe("Task Reopened");
      expect(activities[1].title).toBe("Task Completed");
    });
  });

  describe("edge cases", () => {
    it("returns [] for tasks and activities under ?mock_empty=1 while keeping workspace profile", async () => {
      setMockControls({ empty: true });
      const workspace = await api.member.getWorkspace(SEED_IDS.user.nusrat);
      expect(workspace.member.id).toBe(SEED_IDS.user.nusrat);
      expect(await api.member.listTasks(SEED_IDS.user.nusrat)).toEqual([]);
      expect(await api.member.listActivities(SEED_IDS.user.nusrat)).toEqual([]);
    });

    it("returns null assignment for a valid user with no officeStaff record", async () => {
      const unassigned = getStore().createPlatformUser({
        name: "Unassigned Member",
        email: "unassigned.member@qrew.io",
        platformRole: "Platform User",
      });
      const workspace = await api.member.getWorkspace(unassigned.id);
      expect(workspace.member.id).toBe(unassigned.id);
      expect(workspace.tenant).toBeNull();
      expect(workspace.office).toBeNull();
      expect(workspace.assignment).toBeNull();
    });

    it("handles single-item and many-item task lists cleanly", async () => {
      for (let i = 0; i < 20; i += 1) {
        await api.member.createTask(SEED_IDS.user.tanvir, {
          deptId: SEED_IDS.department.chittagongSecurity,
          title: `Security check item #${i + 1}`,
          category: "Safety",
          priority: i % 2 === 0 ? "High" : "Normal",
          dueTime: "11:45 PM",
        });
      }
      const tanvirTasks = await api.member.listTasks(SEED_IDS.user.tanvir);
      expect(tanvirTasks.length).toBeGreaterThanOrEqual(21);

      // Seed rule: Tanvir is officeStaff in Mongla Office but explicitly belongs to Chittagong Security.
      expect(tanvirTasks[0].deptId).toBe(SEED_IDS.department.chittagongSecurity);

      const newAssigned = getStore().createPlatformUser({
        name: "Single Task Member",
        email: "single.task@qrew.io",
      });
      getStore().addOfficeStaff(SEED_IDS.office.chittagong, {
        userId: newAssigned.id,
        officeRole: "Office Staff",
      });
      await api.member.createTask(newAssigned.id, {
        deptId: SEED_IDS.department.chittagongOps,
        title: "Single shift check",
        category: "Operations",
        priority: "Low",
        dueTime: "03:00 PM",
      });
      expect(await api.member.listTasks(newAssigned.id)).toHaveLength(1);
    });

    it("round-trips Bangla text and maximum-length title and dueTime", async () => {
      const maxTitle = `দৈনিক ডক অডিট ${"ক".repeat(MEMBER_TASK_LIMITS.titleMax - 15)}`;
      const maxDue = `আজ ${"ব".repeat(MEMBER_TASK_LIMITS.dueTimeMax - 3)}`;
      const created = await api.member.createTask(SEED_IDS.user.nusrat, {
        deptId: SEED_IDS.department.chittagongOps,
        title: maxTitle,
        category: "Reporting",
        priority: "Normal",
        dueTime: maxDue,
      });
      expect(created.title).toBe(maxTitle);
      expect(created.dueTime).toBe(maxDue);
    });

    it("returns 409 MEMBER_TASK_CONFLICT when another tab toggles the task concurrently", async () => {
      const tasks = await api.member.listTasks(SEED_IDS.user.nusrat);
      const target = tasks.find((t) => t.status !== "Completed")!;
      expect(target).toBeDefined();

      // Simulate another tab toggling the same task directly in shared state.
      getStore().toggleTaskStatus(target.id);

      const res = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks/${target.id}`, {
        method: "PATCH",
        body: { status: "Completed", expectedStatus: target.status },
      });
      expect(res.status).toBe(409);
      const err = ApiErrorSchema.parse(res.body);
      expect(err.error.code).toBe(MEMBER_ERROR_CODES.taskConflict);
    });

    it("honors ?mock_delay before answering", async () => {
      setMockControls({ delayMs: 120 });
      const start = Date.now();
      await api.member.getWorkspace(SEED_IDS.user.nusrat);
      expect(Date.now() - start).toBeGreaterThanOrEqual(100);
    });
  });

  describe("error cases", () => {
    it("returns 400 VALIDATION_ERROR for invalid JSON payloads", async () => {
      const postRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`, {
        method: "POST",
        rawBody: "{invalid",
      });
      expect(postRes.status).toBe(400);
      expect(ApiErrorSchema.parse(postRes.body).error.code).toBe(MEMBER_ERROR_CODES.validationError);

      const tasks = await api.member.listTasks(SEED_IDS.user.nusrat);
      const patchRes = await rawRequest(
        `/members/${SEED_IDS.user.nusrat}/tasks/${tasks[0].id}`,
        { method: "PATCH", rawBody: "{invalid" },
      );
      expect(patchRes.status).toBe(400);
      expect(ApiErrorSchema.parse(patchRes.body).error.code).toBe(MEMBER_ERROR_CODES.validationError);
    });

    it("returns 422 VALIDATION_ERROR for malformed ids, empty title, overlong text, and extra fields", async () => {
      const badIdRes = await rawRequest("/members/not-a-uuid/workspace");
      expect(badIdRes.status).toBe(422);
      expect(ApiErrorSchema.parse(badIdRes.body).error.code).toBe("VALIDATION_ERROR");

      const badBodyRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`, {
        method: "POST",
        body: {
          deptId: SEED_IDS.department.chittagongOps,
          title: "   ",
          category: "InvalidCat",
          priority: "Urgent",
          dueTime: "",
          unexpected: true,
        },
      });
      expect(badBodyRes.status).toBe(422);
      const parsedErr = ApiErrorSchema.parse(badBodyRes.body);
      expect(parsedErr.error.details?.length).toBeGreaterThanOrEqual(3);
    });

    it("returns 404 for unknown member, cross-member task, or other-office department", async () => {
      const unknownUserRes = await rawRequest(`/members/${UNKNOWN_UUID}/workspace`);
      expect(unknownUserRes.status).toBe(404);
      expect(ApiErrorSchema.parse(unknownUserRes.body).error.code).toBe(
        MEMBER_ERROR_CODES.memberNotFound,
      );

      const otherDeptRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`, {
        method: "POST",
        body: {
          deptId: SEED_IDS.department.dhakaOps,
          title: "Wrong office department",
          category: "Operations",
          priority: "Normal",
          dueTime: "04:00 PM",
        },
      });
      expect(otherDeptRes.status).toBe(404);
      expect(ApiErrorSchema.parse(otherDeptRes.body).error.code).toBe(
        MEMBER_ERROR_CODES.departmentNotFound,
      );

      // Own-data scope: Tanvir cannot patch Nusrat's task id.
      const nusratTasks = await api.member.listTasks(SEED_IDS.user.nusrat);
      const crossUserPatch = await rawRequest(
        `/members/${SEED_IDS.user.tanvir}/tasks/${nusratTasks[0].id}`,
        {
          method: "PATCH",
          body: { status: "Completed" },
        },
      );
      expect(crossUserPatch.status).toBe(404);
      expect(ApiErrorSchema.parse(crossUserPatch.body).error.code).toBe(
        MEMBER_ERROR_CODES.taskNotFound,
      );
    });

    it("returns 409 for unassigned create, duplicate active title, and invalid status transitions", async () => {
      const unassigned = getStore().createPlatformUser({
        name: "No Office User",
        email: "no.office@qrew.io",
      });
      const unassignedRes = await rawRequest(`/members/${unassigned.id}/tasks`, {
        method: "POST",
        body: {
          deptId: SEED_IDS.department.chittagongOps,
          title: "Blocked duty",
          category: "Operations",
          priority: "Normal",
          dueTime: "03:00 PM",
        },
      });
      expect(unassignedRes.status).toBe(409);
      expect(ApiErrorSchema.parse(unassignedRes.body).error.code).toBe(
        MEMBER_ERROR_CODES.memberNotAssigned,
      );

      const dupRes = await rawRequest(`/members/${SEED_IDS.user.nusrat}/tasks`, {
        method: "POST",
        body: {
          deptId: SEED_IDS.department.chittagongOps,
          title: "Conduct dock gantry crane equipment safety checklist",
          category: "Inspection",
          priority: "High",
          dueTime: "02:30 PM",
        },
      });
      expect(dupRes.status).toBe(409);
      expect(ApiErrorSchema.parse(dupRes.body).error.code).toBe(
        MEMBER_ERROR_CODES.taskDuplicate,
      );

      const completedTask = (await api.member.listTasks(SEED_IDS.user.nusrat)).find(
        (t) => t.status === "Completed",
      )!;
      const sameStatusRes = await rawRequest(
        `/members/${SEED_IDS.user.nusrat}/tasks/${completedTask.id}`,
        { method: "PATCH", body: { status: "Completed" } },
      );
      expect(sameStatusRes.status).toBe(409);
      expect(ApiErrorSchema.parse(sameStatusRes.body).error.code).toBe(
        MEMBER_ERROR_CODES.taskInvalidTransition,
      );
    });

    it("surfaces injected 403 and 500 server errors via ApiError and recovers cleanly", async () => {
      setMockControls({ errorStatus: 403 });
      await expect(api.member.getWorkspace(SEED_IDS.user.nusrat)).rejects.toSatisfy(
        (err) => err instanceof ApiError && err.status === 403 && err.isForbidden,
      );

      setMockControls({ errorStatus: 500, errorTimes: 1 });
      await expect(api.member.listTasks(SEED_IDS.user.nusrat)).rejects.toSatisfy(
        (err) => err instanceof ApiError && err.status === 500,
      );
      const recovered = await api.member.listTasks(SEED_IDS.user.nusrat);
      expect(recovered.length).toBeGreaterThanOrEqual(1);
    });
  });
});
