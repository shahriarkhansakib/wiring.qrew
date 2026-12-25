"use client";

import { useMutation, useQuery, useQueryClient , type QueryClient } from "@tanstack/react-query";
import type {
  AcceptTenantInvitationRequest,
  AccessContextDto,
  BetterAuthChangePasswordRequest,
  BetterAuthSignInSuccessResponse,
  BetterAuthTwoFactorDisableRequest,
  BetterAuthTwoFactorEnableRequest,
  BetterAuthTwoFactorVerifyBackupCodeRequest,
  BetterAuthTwoFactorVerifyResponse,
  BetterAuthTwoFactorVerifyTotpRequest,
  BetterAuthUpdateUserRequest,
  ResendVerificationEmailRequest,
  SignInRequest,
  TenantMemberForgotPasswordRequest,
  TenantMemberLoginRequest,
  TenantMemberTwoFactorRequest,
  TenantMemberResetPasswordRequest,
} from "@/contracts";
import { setSigningOut } from "@/lib/auth-redirect";
import { API_MODE } from "../config";
import { api } from "../endpoints";
import { isApiError } from "../errors";
import { queryKeys } from "../query-keys";
import { ACCESS_SNAPSHOT_QUERY_OPTIONS } from "./access-snapshot-options";

export type UniversalSignInResult =
  | { twoFactorRequired: true }
  | {
      twoFactorRequired: false;
      auth: BetterAuthSignInSuccessResponse;
      accessContext: AccessContextDto;
    };

export interface VerifySignInTwoFactorResult {
  auth: BetterAuthTwoFactorVerifyResponse;
  accessContext: AccessContextDto;
}

export type VerifySignInTwoFactorInput =
  | { mode: "totp"; code: BetterAuthTwoFactorVerifyTotpRequest["code"] }
  | { mode: "backup"; code: BetterAuthTwoFactorVerifyBackupCodeRequest["code"] };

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
      if ("twoFactorRedirect" in auth) {
        return { twoFactorRequired: true };
      }
      const accessContext = await api.auth.getAccessContext();
      return { twoFactorRequired: false, auth, accessContext };
    },
    onSuccess: (result) => {
      if (result.twoFactorRequired) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/**
 * Completes a Better Auth 2FA sign-in challenge via TOTP or backup code and then loads
 * `GET /api/v1/access-context` for post-sign-in routing.
 */
export function useVerifySignInTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: VerifySignInTwoFactorInput): Promise<VerifySignInTwoFactorResult> => {
      const auth =
        input.mode === "backup"
          ? await api.auth.verifyTwoFactorBackupCode({ code: input.code })
          : await api.auth.verifyTwoFactorTotp({ code: input.code });
      const accessContext = await api.auth.getAccessContext();
      return { auth, accessContext };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/** Starts Better Auth TOTP 2FA enrollment (`POST /api/auth/two-factor/enable`). */
export function useBetterAuthEnableTwoFactor() {
  return useMutation({
    mutationFn: (body: BetterAuthTwoFactorEnableRequest) => api.auth.enableTwoFactor(body),
  });
}

/** Confirms Better Auth TOTP 2FA enrollment (`POST /api/auth/two-factor/verify-totp`). */
export function useBetterAuthVerifyTwoFactorEnrollment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BetterAuthTwoFactorVerifyTotpRequest) => api.auth.verifyTwoFactorTotp(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/** Disables Better Auth TOTP 2FA (`POST /api/auth/two-factor/disable`). */
export function useBetterAuthDisableTwoFactor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BetterAuthTwoFactorDisableRequest) => api.auth.disableTwoFactor(body),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.me() });
      void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.all });
    },
  });
}

/** A 4xx from sign-out means the server has no active session to end. */
export function isAlreadySignedOutError(error: unknown): boolean {
  return isApiError(error) && error.status >= 400 && error.status < 500;
}

/**
 * Executes a sign-out request, treating 4xx responses as already signed out so expired sessions
 * still clear the cache and redirect cleanly; network and 5xx errors re-throw.
 */
export async function runSignOutRequest(request: () => Promise<unknown>): Promise<void> {
  try {
    await request();
  } catch (error) {
    if (!isAlreadySignedOutError(error)) {
      throw error;
    }
  }
}

/** Signs out a universal account via Better Auth (`POST /api/auth/sign-out`) and clears cache. */
export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: async () => {
      setSigningOut(true);
      await queryClient.cancelQueries();
    },
    mutationFn: () => runSignOutRequest(() => api.auth.signOut()),
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
    },
    onError: () => {
      setSigningOut(false);
    },
  });
}

/** Resends verification email for an unverified universal account. */
export function useResendVerificationEmail() {
  return useMutation({
    mutationFn: (body: ResendVerificationEmailRequest) => api.auth.resendVerificationEmail(body),
  });
}

/** Requests a Better Auth password reset link for a universal account. */
export function useRequestPasswordReset() {
  return useMutation({
    mutationFn: (body: { email: string; redirectTo?: string }) =>
      api.auth.requestPasswordReset(body),
  });
}

/** Resets a universal account password using a Better Auth token and clears cached queries. */
export function useResetPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { token: string; newPassword: string }) => api.auth.resetPassword(body),
    onSuccess: () => {
      queryClient.clear();
    },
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

/** Loads tenant-scoped session identity & context (`GET /api/v1/t/{tenantSlug}/access-context`). */
export function useTenantAccessContext(
  tenantSlug: string,
  options?: { enabled?: boolean }
) {
  const trimmed = tenantSlug.trim();
  return useQuery({
    queryKey: queryKeys.auth.tenantAccessContext(trimmed),
    queryFn: ({ signal }) => api.auth.getTenantAccessContext(trimmed, signal),
    enabled: trimmed.length > 0 && (options?.enabled ?? true),
    retry: false,
  });
}

/** Flattened authorization grants and entitlements for a tenant staff member (`GET /api/v1/t/{tenantSlug}/me/access`). */
export function useTenantAccessSnapshot(
  tenantSlug: string,
  options?: { enabled?: boolean }
) {
  const trimmed = tenantSlug.trim();
  return useQuery({
    queryKey: queryKeys.auth.tenantAccess(trimmed),
    queryFn: ({ signal }) => api.auth.getTenantAccessSnapshot(trimmed, signal),
    enabled: trimmed.length > 0 && (options?.enabled ?? true),
    ...ACCESS_SNAPSHOT_QUERY_OPTIONS,
  });
}

function invalidateTenantSession(queryClient: QueryClient, tenantSlug: string): void {
  void queryClient.invalidateQueries({ queryKey: queryKeys.account.all });
  void queryClient.invalidateQueries({ queryKey: queryKeys.auth.tenantAccessContext(tenantSlug) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.auth.tenantAccess(tenantSlug) });
}

/** Signs in a tenant staff member via `POST /api/v1/t/{tenantSlug}/auth/login`. */
export function useTenantSignIn(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TenantMemberLoginRequest) => api.auth.tenantSignIn(tenantSlug, body),
    onSuccess: (result) => {
      // A code is still to come: there is no session yet.
      if ("twoFactorRequired" in result) return;
      invalidateTenantSession(queryClient, tenantSlug);
    },
  });
}

/** Finishes a company sign-in via `POST /api/v1/t/{tenantSlug}/auth/two-factor`. */
export function useTenantVerifyTwoFactor(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TenantMemberTwoFactorRequest) =>
      api.auth.tenantVerifyTwoFactor(tenantSlug, body),
    onSuccess: () => invalidateTenantSession(queryClient, tenantSlug),
  });
}

/** Signs out a tenant staff member via `POST /api/v1/t/{tenantSlug}/auth/logout` and clears cache. */
export function useTenantSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: async () => {
      setSigningOut(true);
      await queryClient.cancelQueries();
    },
    mutationFn: (tenantSlug: string) => runSignOutRequest(() => api.auth.tenantSignOut(tenantSlug)),
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
    },
    onError: () => {
      setSigningOut(false);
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
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AcceptTenantInvitationRequest) => api.auth.acceptInvitation(tenantSlug, body),
    onSuccess: () => {
      invalidateTenantSession(queryClient, tenantSlug);
      void queryClient.invalidateQueries({ queryKey: ["tenants"] });
      void queryClient.invalidateQueries({ queryKey: ["offices"] });
    },
  });
}

/** Requests a password reset email for a tenant staff member. */
export function useTenantForgotPassword(tenantSlug: string) {
  return useMutation({
    mutationFn: (body: TenantMemberForgotPasswordRequest) =>
      api.auth.tenantForgotPassword(tenantSlug, body),
  });
}

/** Resets a tenant staff member's password using a reset token and clears cached queries. */
export function useTenantResetPassword(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TenantMemberResetPasswordRequest) =>
      api.auth.tenantResetPassword(tenantSlug, body),
    onSuccess: () => {
      queryClient.clear();
    },
  });
}
