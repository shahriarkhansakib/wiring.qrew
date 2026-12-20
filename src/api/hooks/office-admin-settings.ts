"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  UpdateOfficeDeliverySettingsRequest,
  UpdateOfficePaymentSettingsRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { officeKeys } from "../query-keys";

export function useOfficeDeliverySettings(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.delivery(officeId),
    queryFn: ({ signal }) => api.office.adminSettings.getDelivery(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateOfficeDeliverySettings(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficeDeliverySettingsRequest) =>
      api.office.adminSettings.updateDelivery(officeId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(officeKeys.settings.delivery(officeId), updated);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: officeKeys.settings.delivery(officeId) }),
  });
}

export function useOfficePaymentSettings(officeId: string) {
  return useQuery({
    queryKey: officeKeys.settings.payment(officeId),
    queryFn: ({ signal }) => api.office.adminSettings.getPayment(officeId, signal),
    enabled: Boolean(officeId),
  });
}

export function useUpdateOfficePaymentSettings(officeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateOfficePaymentSettingsRequest) =>
      api.office.adminSettings.updatePayment(officeId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(officeKeys.settings.payment(officeId), updated);
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: officeKeys.settings.payment(officeId) }),
  });
}
