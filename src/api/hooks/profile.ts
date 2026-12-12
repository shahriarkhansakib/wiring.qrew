"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ChangePasswordRequest,
  ProfileContextQuery,
  TwoFactorConfirmRequest,
  UpdateProfileAppearanceRequest,
  UpdateProfileRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export function useProfile(ctx: ProfileContextQuery = {}, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.profile.detail(ctx),
    queryFn: ({ signal }) => api.profile.get(ctx, signal),
    enabled: options?.enabled ?? true,
  });
}

export function useUpdateProfile(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProfileRequest) => api.profile.update(body, ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
    },
  });
}

export function useResetProfile(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.profile.reset(ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
    },
  });
}

export function useChangePassword(ctx: ProfileContextQuery = {}) {
  return useMutation({
    mutationFn: (body: ChangePasswordRequest) => api.profile.changePassword(body, ctx),
  });
}

export function useEnrollTwoFactor(ctx: ProfileContextQuery = {}) {
  return useMutation({
    mutationFn: () => api.profile.enrollTwoFactor(ctx),
  });
}

export function useConfirmTwoFactor(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TwoFactorConfirmRequest) => api.profile.confirmTwoFactor(body, ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
    },
  });
}

export function useTwoFactorBackupCodes(ctx: ProfileContextQuery = {}, enabled = false) {
  return useQuery({
    queryKey: queryKeys.profile.backupCodes(ctx),
    queryFn: ({ signal }) => api.profile.getBackupCodes(ctx, signal),
    enabled,
  });
}

export function useDisableTwoFactor(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.profile.disableTwoFactor(ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
    },
  });
}

export function useProfileAppearance(ctx: ProfileContextQuery = {}) {
  return useQuery({
    queryKey: queryKeys.profile.appearance(ctx),
    queryFn: ({ signal }) => api.profile.getAppearance(ctx, signal),
  });
}

export function useUpdateProfileAppearance(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateProfileAppearanceRequest) => api.profile.updateAppearance(body, ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.appearance(ctx) });
    },
  });
}

export function useResetProfileAppearance(ctx: ProfileContextQuery = {}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.profile.resetAppearance(ctx),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.profile.appearance(ctx) });
    },
  });
}
