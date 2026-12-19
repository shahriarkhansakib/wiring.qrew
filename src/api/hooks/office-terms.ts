"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateOfficeTermsRequest } from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeTerms(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.terms(officeId),
    queryFn: ({ signal }) => api.office.terms.get(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateOfficeTerms(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeTermsRequest) => api.office.terms.update(officeId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(officeKeys.settings.terms(officeId), updated);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: officeKeys.settings.terms(officeId) }),
  });
}
