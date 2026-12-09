"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdatePlatformSettingsRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function usePlatformSettings() {
  return useQuery({
    queryKey: queryKeys.superAdmin.platformSettings.detail(),
    queryFn: ({ signal }) => api.superAdmin.platformSettings.get(signal),
  });
}

export function useUpdatePlatformSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdatePlatformSettingsRequest) =>
      api.superAdmin.platformSettings.update(body),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.platformSettings.all,
      }),
  });
}
