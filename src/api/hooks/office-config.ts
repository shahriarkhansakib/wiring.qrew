"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ClearRenamedOfficeFieldsRequest } from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeConfig(officeId: string) {
  return useQuery({
    queryKey: officeKeys.config.detail(officeId),
    queryFn: ({ signal }) => api.office.config.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useClearRenamedOfficeFields(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ClearRenamedOfficeFieldsRequest) =>
      api.office.config.clearRenamedFields(officeId, body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.config.detail(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.clients.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
      ]),
  });
}
