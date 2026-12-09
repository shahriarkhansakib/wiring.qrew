import { HttpResponse, http } from "msw";
import type { z } from "zod";
import {
  CreateMemberTaskRequestSchema,
  MEMBER_ERROR_CODES as CODES,
  MemberTaskParamsSchema,
  MemberUserParamsSchema,
  UpdateMemberTaskStatusRequestSchema,
  type MemberActivityListResponse,
  type MemberTaskListResponse,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toMemberActivityDto, toMemberTaskDto, toMemberWorkspaceDto } from "../member-mappers";

const MEMBER_BASE = "*/api/v1/members/:userId";

function resolveUser(rawUserId: unknown) {
  const parsed = MemberUserParamsSchema.safeParse({ userId: rawUserId });
  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid member id") };
  }
  const db = getMockDb();
  const targetId = parsed.data.userId.toLowerCase();
  const user = db.data.users.find((u) => u.id.toLowerCase() === targetId);
  if (!user) {
    return { response: errorResponse(404, CODES.memberNotFound, "Member not found") };
  }
  return { db, user };
}

async function readJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ data: z.infer<T> } | { response: Response }> {
  let json: unknown;
  try {
    const text = await request.text();
    json = text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return {
      response: errorResponse(400, CODES.validationError, "The request body is not valid JSON"),
    };
  }
  const parsed = schema.safeParse(json ?? {});
  return parsed.success
    ? { data: parsed.data }
    : { response: validationErrorResponse(parsed.error, "Invalid member task payload") };
}

function isAllowedStatusTransition(currentStatus: string, nextStatus: "In Progress" | "Completed"): boolean {
  if (currentStatus === "Pending" || currentStatus === "In Progress") {
    return nextStatus === "Completed";
  }
  if (currentStatus === "Completed") {
    return nextStatus === "In Progress";
  }
  return false;
}

/**
 * Member workspace handlers (`/api/v1/members/{userId}/...`).
 * Reads and writes are scoped to `userId`; real auth/RBAC awaits #3 (401/403 come from `?mock_error=`).
 */
export const memberHandlers = [
  http.get(`${MEMBER_BASE}/workspace`, ({ params }) => {
    const resolved = resolveUser(params.userId);
    if ("response" in resolved) return resolved.response;

    const { db, user } = resolved;
    const officeStaff =
      (db.data.officeStaff || []).find((os) => os.userId.toLowerCase() === user.id.toLowerCase()) ??
      null;
    const office = officeStaff ? db.getOfficeById(officeStaff.officeId) : null;
    const tenant = office?.tenant ?? null;
    const departmentMember =
      (db.data.departmentMembers || []).find(
        (dm) => dm.userId.toLowerCase() === user.id.toLowerCase(),
      ) ?? null;
    const department = departmentMember
      ? db.getDepartmentById(departmentMember.deptId)
      : office
        ? db.getDepartments(office.id)[0] ?? null
        : null;

    return HttpResponse.json(
      toMemberWorkspaceDto({
        user,
        tenant,
        office,
        officeStaff,
        department,
        departmentMember,
      }),
    );
  }),

  http.get(`${MEMBER_BASE}/tasks`, ({ params }) => {
    const resolved = resolveUser(params.userId);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies MemberTaskListResponse);
    }

    const tasks = resolved.db.getMemberTasks(resolved.user.id).map(toMemberTaskDto);
    return HttpResponse.json(tasks);
  }),

  http.post(`${MEMBER_BASE}/tasks`, async ({ params, request }) => {
    const resolved = resolveUser(params.userId);
    if ("response" in resolved) return resolved.response;

    const bodyResult = await readJsonBody(request, CreateMemberTaskRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const { db, user } = resolved;
    const { deptId, title, category, priority, dueTime } = bodyResult.data;

    const officeStaff =
      (db.data.officeStaff || []).find((os) => os.userId.toLowerCase() === user.id.toLowerCase()) ??
      null;
    const office = officeStaff ? db.getOfficeById(officeStaff.officeId) : null;
    if (!officeStaff || !office) {
      return errorResponse(
        409,
        CODES.memberNotAssigned,
        `${user.name} is not assigned to an office, so no duty can be added.`,
      );
    }

    // Prototype seed data allows specialist cross-office department memberships (e.g. Mongla staff
    // holding a Chittagong Security department assignment), so accept departments inside the
    // member's assigned office OR explicit `departmentMembers` assignments for this user.
    const isMemberDept = (db.data.departmentMembers || []).some(
      (dm) =>
        dm.userId.toLowerCase() === user.id.toLowerCase() &&
        dm.deptId.toLowerCase() === deptId.toLowerCase(),
    );
    const department =
      db.getDepartments(office.id).find((d) => d.id.toLowerCase() === deptId.toLowerCase()) ??
      (isMemberDept ? db.getDepartmentById(deptId) : null);
    if (!department) {
      return errorResponse(
        404,
        CODES.departmentNotFound,
        "Selected department was not found in the member's office or department assignments",
      );
    }

    const normalizedTitle = title.toLowerCase();
    const duplicate = db
      .getMemberTasks(user.id)
      .find(
        (t) =>
          t.deptId.toLowerCase() === department.id.toLowerCase() &&
          t.status !== "Completed" &&
          t.title.trim().toLowerCase() === normalizedTitle,
      );
    if (duplicate) {
      return errorResponse(
        409,
        CODES.taskDuplicate,
        `An active duty titled "${title}" already exists for this shift.`,
        [
          {
            field: "title",
            code: CODES.taskDuplicate,
            message: "An active duty with this description already exists",
          },
        ],
      );
    }

    const created = db.createMemberTask(user.id, department.id, title, priority, dueTime, category);
    notifyMockDbChanged();
    return HttpResponse.json(toMemberTaskDto(created), { status: 201 });
  }),

  http.patch(`${MEMBER_BASE}/tasks/:taskId`, async ({ params, request }) => {
    const parsedParams = MemberTaskParamsSchema.safeParse({
      userId: params.userId,
      taskId: params.taskId,
    });
    if (!parsedParams.success) {
      return validationErrorResponse(parsedParams.error, "Invalid member task params");
    }

    const db = getMockDb();
    const userId = parsedParams.data.userId.toLowerCase();
    const taskId = parsedParams.data.taskId.toLowerCase();
    const user = db.data.users.find((u) => u.id.toLowerCase() === userId);
    if (!user) {
      return errorResponse(404, CODES.memberNotFound, "Member not found");
    }

    const bodyResult = await readJsonBody(request, UpdateMemberTaskStatusRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const existing = (db.data.memberTasks || []).find(
      (t) => t.id.toLowerCase() === taskId && t.userId.toLowerCase() === user.id.toLowerCase(),
    );
    if (!existing) {
      return errorResponse(404, CODES.taskNotFound, "Member duty not found");
    }

    const { status, expectedStatus } = bodyResult.data;
    if (expectedStatus && existing.status !== expectedStatus) {
      return errorResponse(
        409,
        CODES.taskConflict,
        `Duty "${existing.title}" already changed to "${existing.status}" in another session. Refresh to sync.`,
      );
    }

    if (!isAllowedStatusTransition(existing.status, status)) {
      return errorResponse(
        409,
        CODES.taskInvalidTransition,
        `Cannot transition duty from "${existing.status}" to "${status}".`,
      );
    }

    const updated = db.toggleTaskStatus(existing.id);
    if (!updated) {
      return errorResponse(404, CODES.taskNotFound, "Member duty not found");
    }

    notifyMockDbChanged();
    return HttpResponse.json(toMemberTaskDto(updated));
  }),

  http.get(`${MEMBER_BASE}/activities`, ({ params }) => {
    const resolved = resolveUser(params.userId);
    if ("response" in resolved) return resolved.response;

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies MemberActivityListResponse);
    }

    const activities = resolved.db.getMemberActivities(resolved.user.id).map(toMemberActivityDto);
    return HttpResponse.json(activities);
  }),
];
