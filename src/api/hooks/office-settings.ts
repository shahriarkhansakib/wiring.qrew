"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateOfficeSettingsRequest } from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeSettings(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.detail(officeId),
    queryFn: ({ signal }) => api.office.settings.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateOfficeSettings(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeSettingsRequest) => api.office.settings.update(officeId, body),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: officeKeys.settings.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.files.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.wallets.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.staffs.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.requisitions.all(officeId) }),
        queryClient.invalidateQueries({ queryKey: officeKeys.expenses.all(officeId) }),
      ]),
  });
}
