"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateMemberTaskRequest, UpdateMemberTaskStatusRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** Member profile, office/department assignment, and demo switcher list. */
export function useMemberWorkspace(userId: string) {
  const trimmed = userId.trim();
  return useQuery({
    queryKey: queryKeys.member.workspace(trimmed),
    queryFn: ({ signal }) => api.member.getWorkspace(trimmed, signal),
    enabled: trimmed.length > 0,
  });
}

/** Member's own assigned checklist duties (`GET /api/v1/members/{userId}/tasks`). */
export function useMemberTasks(userId: string, enabled = true) {
  const trimmed = userId.trim();
  return useQuery({
    queryKey: queryKeys.member.tasks(trimmed),
    queryFn: ({ signal }) => api.member.listTasks(trimmed, signal),
    enabled: trimmed.length > 0 && enabled,
  });
}

/** Member's recent shift activity feed (`GET /api/v1/members/{userId}/activities`). */
export function useMemberActivities(userId: string, enabled = true) {
  const trimmed = userId.trim();
  return useQuery({
    queryKey: queryKeys.member.activities(trimmed),
    queryFn: ({ signal }) => api.member.listActivities(trimmed, signal),
    enabled: trimmed.length > 0 && enabled,
  });
}

/** Creates a duty in the member's own checklist (`POST /api/v1/members/{userId}/tasks`). */
export function useCreateMemberTask(userId: string) {
  const queryClient = useQueryClient();
  const trimmed = userId.trim();
  return useMutation({
    mutationFn: (body: CreateMemberTaskRequest) => api.member.createTask(trimmed, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.member.tasks(trimmed) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.member.activities(trimmed) });
    },
  });
}

/** Updates a duty status (`PATCH /api/v1/members/{userId}/tasks/{taskId}`). */
export function useUpdateMemberTaskStatus(userId: string) {
  const queryClient = useQueryClient();
  const trimmed = userId.trim();
  return useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: UpdateMemberTaskStatusRequest }) =>
      api.member.updateTaskStatus(trimmed, taskId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.member.tasks(trimmed) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.member.activities(trimmed) });
    },
  });
}
