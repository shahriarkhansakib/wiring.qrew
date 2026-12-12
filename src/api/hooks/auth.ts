"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AccessContextDto,
  BetterAuthChangePasswordRequest,
  BetterAuthSignInResponse,
  BetterAuthUpdateUserRequest,
  InvitationAcceptRequest,
  ResendVerificationEmailRequest,
  SignInRequest,
  TenantLoginRequest,
} from "@/contracts";
import { API_MODE } from "../config";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

export interface UniversalSignInResult {
  auth: BetterAuthSignInResponse;
  accessContext: AccessContextDto;
}

/** Fetches fictional demo presets in mock mode only (`GET /api/v1/auth/demo-presets`). */
export function useDemoAuthPresets() {
  return useQuery({
    queryKey: queryKeys.auth.demoPresets(),
    queryFn: ({ signal }) => api.auth.getDemoPresets(signal),
    enabled: API_MODE === "mock",
  });
}

/**
 * Signs in a universal account via Better Auth (`POST /api/auth/sign-in/email`)
 * and then loads `GET /api/v1/access-context` for post-sign-in routing.
 */
export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: SignInRequest): Promise<UniversalSignInResult> => {
      const auth = await api.auth.signInEmail(body);
      const accessContext = await api.auth.getAccessContext();
      return { auth, accessContext };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
    },
  });
}

/** Signs out a universal account via Better Auth (`POST /api/auth/sign-out`) and clears cache. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.auth.signOut(),
    onSettled: () => {
      queryClient.clear();
    },
  });
}

/** Resends verification email for an unverified universal account. */
export function useResendVerificationEmail() {
  return useMutation({
    mutationFn: (body: ResendVerificationEmailRequest) => api.auth.resendVerificationEmail(body),
  });
}

/** Updates the signed-in universal user's name via Better Auth (`POST /api/auth/update-user`). */
export function useBetterAuthUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BetterAuthUpdateUserRequest) => api.auth.updateUser(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
    },
  });
}

/** Changes the signed-in universal user's password via Better Auth (`POST /api/auth/change-password`). */
export function useBetterAuthChangePassword() {
  return useMutation({
    mutationFn: (body: BetterAuthChangePasswordRequest) => api.auth.changePassword(body),
  });
}

/** Signs in a tenant staff member via `POST /api/v1/t/{tenantSlug}/auth/login`. */
export function useTenantSignIn(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TenantLoginRequest) => api.auth.tenantSignIn(tenantSlug, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.tenantAccess(tenantSlug) });
    },
  });
}

/** Signs out a tenant staff member via `POST /api/v1/t/{tenantSlug}/auth/logout` and clears cache. */
export function useTenantSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tenantSlug: string) => api.auth.tenantSignOut(tenantSlug),
    onSettled: () => {
      queryClient.clear();
    },
  });
}

/** Previews a staff invitation token via `GET /api/v1/t/{tenantSlug}/invitations/preview`. */
export function useInvitationPreview(tenantSlug: string, token: string) {
  return useQuery({
    queryKey: queryKeys.auth.invitationPreview(tenantSlug, token),
    queryFn: ({ signal }) => api.auth.previewInvitation(tenantSlug, token, signal),
    enabled: Boolean(tenantSlug && token),
    retry: false,
  });
}

/** Accepts a staff invitation via `POST /api/v1/t/{tenantSlug}/invitations/accept`. */
export function useAcceptInvitation(tenantSlug: string) {
  return useMutation({
    mutationFn: (body: InvitationAcceptRequest) => api.auth.acceptInvitation(tenantSlug, body),
  });
}
