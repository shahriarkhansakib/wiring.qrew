import {
  MemberActivityListResponseSchema,
  MemberTaskDtoSchema,
  MemberTaskListResponseSchema,
  MemberWorkspaceDtoSchema,
  type CreateMemberTaskRequest,
  type MemberActivityListResponse,
  type MemberTaskDto,
  type MemberTaskListResponse,
  type MemberWorkspaceDto,
  type UpdateMemberTaskStatusRequest,
} from "@/contracts";
import { apiFetch } from "../client";

/** Member workspace API (`/api/v1/members/{userId}/...`). */
export const memberApi = {
  /** GET /api/v1/members/{userId}/workspace — profile, tenant/office/department assignment, and demo switcher list. */
  getWorkspace(userId: string, signal?: AbortSignal): Promise<MemberWorkspaceDto> {
    return apiFetch(`/members/${encodeURIComponent(userId)}/workspace`, {
      schema: MemberWorkspaceDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/members/{userId}/tasks — the member's own shift duties in newest-first order. */
  listTasks(userId: string, signal?: AbortSignal): Promise<MemberTaskListResponse> {
    return apiFetch(`/members/${encodeURIComponent(userId)}/tasks`, {
      schema: MemberTaskListResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/members/{userId}/tasks — add a duty to the member's checklist. */
  createTask(userId: string, body: CreateMemberTaskRequest): Promise<MemberTaskDto> {
    return apiFetch(`/members/${encodeURIComponent(userId)}/tasks`, {
      method: "POST",
      body,
      schema: MemberTaskDtoSchema,
    });
  },

  /** PATCH /api/v1/members/{userId}/tasks/{taskId} — update a duty status. */
  updateTaskStatus(
    userId: string,
    taskId: string,
    body: UpdateMemberTaskStatusRequest,
  ): Promise<MemberTaskDto> {
    return apiFetch(`/members/${encodeURIComponent(userId)}/tasks/${encodeURIComponent(taskId)}`, {
      method: "PATCH",
      body,
      schema: MemberTaskDtoSchema,
    });
  },

  /** GET /api/v1/members/{userId}/activities — recent shift and task events for this member. */
  listActivities(userId: string, signal?: AbortSignal): Promise<MemberActivityListResponse> {
    return apiFetch(`/members/${encodeURIComponent(userId)}/activities`, {
      schema: MemberActivityListResponseSchema,
      signal,
    });
  },
};
