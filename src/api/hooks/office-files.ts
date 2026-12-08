"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdvanceOfficeFileStageRequest,
  ArchiveOfficeFileRequest,
  CreateOfficeFileRequest,
  ListOfficeFilesQuery,
  UpdateOfficeFileRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeFiles(officeId: string, query: Partial<ListOfficeFilesQuery> = {}) {
  return useQuery({
    queryKey: officeKeys.files.list(officeId, query),
    queryFn: ({ signal }) => api.office.files.list(officeId, query, signal),
    enabled: Boolean(officeId),
  });
}

export function useOfficeFile(officeId: string, fileId: string) {
  return useQuery({
    queryKey: officeKeys.files.detail(officeId, fileId),
    queryFn: ({ signal }) => api.office.files.get(officeId, fileId, signal),
    enabled: Boolean(officeId && fileId),
  });
}

export function useCreateOfficeFile(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateOfficeFileRequest) => api.office.files.create(officeId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
  });
}

export function useUpdateOfficeFile(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, body }: { fileId: string; body: UpdateOfficeFileRequest }) =>
      api.office.files.update(officeId, fileId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
  });
}

export function useAdvanceOfficeFileStage(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, body }: { fileId: string; body: AdvanceOfficeFileStageRequest }) =>
      api.office.files.advanceStage(officeId, fileId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
  });
}

export function useArchiveOfficeFile(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ fileId, body }: { fileId: string; body: ArchiveOfficeFileRequest }) =>
      api.office.files.archive(officeId, fileId, body),
    onSettled: () => queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
  });
}
