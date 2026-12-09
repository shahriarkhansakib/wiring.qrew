"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreatePlatformUserRequest, UpdatePlatformUserRequest } from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function usePlatformUsers() {
  return useQuery({
    queryKey: queryKeys.superAdmin.platformAccess.users(),
    queryFn: ({ signal }) => api.superAdmin.platformAccess.listUsers(signal),
  });
}

export function usePlatformRoles() {
  return useQuery({
    queryKey: queryKeys.superAdmin.platformAccess.roles(),
    queryFn: ({ signal }) => api.superAdmin.platformAccess.listRoles(signal),
  });
}

export function useCreatePlatformUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreatePlatformUserRequest) =>
      api.superAdmin.platformAccess.createUser(body),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.platformAccess.all,
      }),
  });
}

export function useUpdatePlatformUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, body }: { userId: string; body: UpdatePlatformUserRequest }) =>
      api.superAdmin.platformAccess.updateUser(userId, body),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.platformAccess.all,
      }),
  });
}

export function useDeletePlatformUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api.superAdmin.platformAccess.deleteUser(userId),
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.superAdmin.platformAccess.all,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.platform.tenants.all,
      });
    },
  });
}
