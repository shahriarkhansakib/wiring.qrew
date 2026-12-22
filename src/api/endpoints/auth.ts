import { z } from "zod";
import {
  AcceptInvitationResponseDtoSchema,
  AccessContextDtoSchema,
  AccessSnapshotDtoSchema,
  BetterAuthChangePasswordResponseSchema,
  BetterAuthSignInResponseSchema,
  BetterAuthTwoFactorDisableResponseSchema,
  BetterAuthTwoFactorEnableResponseSchema,
  BetterAuthTwoFactorVerifyResponseSchema,
  BetterAuthUpdateUserResponseSchema,
  DemoAuthPresetListResponseSchema,
  InvitationPreviewDtoSchema,
  PublicHostDtoSchema,
  TenantMemberLoginResponseDtoSchema,
  TenantPortalAccessContextDtoSchema,
  type PublicHostDto,
  type TenantMemberLoginResponseDto,
  type TenantMemberTwoFactorRequest,
  type AcceptInvitationResponseDto,
  type AcceptTenantInvitationRequest,
  type AccessContextDto,
  type AccessSnapshotDto,
  type BetterAuthChangePasswordRequest,
  type BetterAuthChangePasswordResponse,
  type BetterAuthSignInResponse,
  type BetterAuthTwoFactorDisableRequest,
  type BetterAuthTwoFactorDisableResponse,
  type BetterAuthTwoFactorEnableRequest,
  type BetterAuthTwoFactorEnableResponse,
  type BetterAuthTwoFactorVerifyBackupCodeRequest,
  type BetterAuthTwoFactorVerifyResponse,
  type BetterAuthTwoFactorVerifyTotpRequest,
  type BetterAuthUpdateUserRequest,
  type BetterAuthUpdateUserResponse,
  type DemoAuthPresetListResponse,
  type InvitationPreviewDto,
  type ResendVerificationEmailRequest,
  type SignInRequest,
  type TenantMemberForgotPasswordRequest,
  type TenantMemberLoginRequest,
  type TenantMemberResetPasswordRequest,
  type TenantPortalAccessContextDto,
} from "@/contracts";
import { apiFetch, authFetch } from "../client";

const TenantForgotPasswordResponseSchema = z.object({
  accepted: z.literal(true),
  message: z.string(),
});

const TenantResetPasswordResponseSchema = z.object({
  reset: z.literal(true),
});

export type TenantForgotPasswordResponseDto = z.infer<typeof TenantForgotPasswordResponseSchema>;
export type TenantResetPasswordResponseDto = z.infer<typeof TenantResetPasswordResponseSchema>;

/** Authentication endpoints for universal Better Auth, tenant member auth, invitations, and mock demo presets. */
export const authApi = {
  /** GET /api/v1/auth/demo-presets — mock-only fictional demo account presets. */
  getDemoPresets(signal?: AbortSignal): Promise<DemoAuthPresetListResponse> {
    return apiFetch("/auth/demo-presets", {
      schema: DemoAuthPresetListResponseSchema,
      signal,
    });
  },

  /** POST /api/auth/sign-in/email — Better Auth email/password sign-in for universal accounts. */
  signInEmail(body: SignInRequest): Promise<BetterAuthSignInResponse> {
    return authFetch("/sign-in/email", {
      method: "POST",
      body,
      schema: BetterAuthSignInResponseSchema,
    });
  },

  /** GET /api/v1/access-context — load post-sign-in default redirect path for universal accounts. */
  getAccessContext(signal?: AbortSignal): Promise<AccessContextDto> {
    return apiFetch("/access-context", {
      schema: AccessContextDtoSchema,
      signal,
    });
  },

  /** POST /api/auth/sign-out — Better Auth sign-out for universal accounts. */
  signOut(): Promise<void> {
    return authFetch("/sign-out", {
      method: "POST",
      body: {},
      schema: null,
    });
  },

  /** POST /api/auth/send-verification-email — resend email verification link for unverified accounts. */
  resendVerificationEmail(body: ResendVerificationEmailRequest): Promise<void> {
    return authFetch("/send-verification-email", {
      method: "POST",
      body,
      schema: null,
    });
  },

  /** POST /api/auth/request-password-reset — Better Auth password reset request for universal accounts. */
  requestPasswordReset(body: { email: string; redirectTo?: string }): Promise<void> {
    return authFetch("/request-password-reset", {
      method: "POST",
      body,
      schema: null,
    });
  },

  /** POST /api/auth/reset-password — Better Auth password reset completion for universal accounts. */
  resetPassword(body: { token: string; newPassword: string }): Promise<void> {
    return authFetch("/reset-password", {
      method: "POST",
      body,
      schema: null,
    });
  },

  /** POST /api/auth/update-user — update current universal user's name via Better Auth. */
  updateUser(body: BetterAuthUpdateUserRequest): Promise<BetterAuthUpdateUserResponse> {
    return authFetch("/update-user", {
      method: "POST",
      body,
      schema: BetterAuthUpdateUserResponseSchema,
    });
  },

  /** POST /api/auth/change-password — change current universal user's password via Better Auth. */
  changePassword(
    body: BetterAuthChangePasswordRequest,
  ): Promise<BetterAuthChangePasswordResponse> {
    return authFetch("/change-password", {
      method: "POST",
      body,
      schema: BetterAuthChangePasswordResponseSchema,
    });
  },

  /** POST /api/auth/two-factor/enable — start TOTP 2FA enrollment via Better Auth. */
  enableTwoFactor(
    body: BetterAuthTwoFactorEnableRequest,
  ): Promise<BetterAuthTwoFactorEnableResponse> {
    return authFetch("/two-factor/enable", {
      method: "POST",
      body,
      schema: BetterAuthTwoFactorEnableResponseSchema,
      skipUnauthorizedRedirect: true,
    });
  },

  /** POST /api/auth/two-factor/verify-totp — verify a 6-digit TOTP code (enrollment or sign-in). */
  verifyTwoFactorTotp(
    body: BetterAuthTwoFactorVerifyTotpRequest,
  ): Promise<BetterAuthTwoFactorVerifyResponse> {
    return authFetch("/two-factor/verify-totp", {
      method: "POST",
      body,
      schema: BetterAuthTwoFactorVerifyResponseSchema,
      skipUnauthorizedRedirect: true,
    });
  },

  /** POST /api/auth/two-factor/verify-backup-code — verify a single-use backup code during sign-in. */
  verifyTwoFactorBackupCode(
    body: BetterAuthTwoFactorVerifyBackupCodeRequest,
  ): Promise<BetterAuthTwoFactorVerifyResponse> {
    return authFetch("/two-factor/verify-backup-code", {
      method: "POST",
      body,
      schema: BetterAuthTwoFactorVerifyResponseSchema,
      skipUnauthorizedRedirect: true,
    });
  },

  /** POST /api/auth/two-factor/disable — disable TOTP 2FA via Better Auth. */
  disableTwoFactor(
    body: BetterAuthTwoFactorDisableRequest,
  ): Promise<BetterAuthTwoFactorDisableResponse> {
    return authFetch("/two-factor/disable", {
      method: "POST",
      body,
      schema: BetterAuthTwoFactorDisableResponseSchema,
      skipUnauthorizedRedirect: true,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/auth/login — sign in as a tenant staff member. */
  tenantSignIn(
    tenantSlug: string,
    body: TenantMemberLoginRequest
  ): Promise<TenantMemberLoginResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/login`, {
      method: "POST",
      body,
      schema: TenantMemberLoginResponseDtoSchema,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/auth/two-factor — finish a company sign-in with a code. */
  tenantVerifyTwoFactor(
    tenantSlug: string,
    body: TenantMemberTwoFactorRequest
  ): Promise<TenantPortalAccessContextDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/two-factor`, {
      method: "POST",
      body,
      schema: TenantPortalAccessContextDtoSchema,
      skipUnauthorizedRedirect: true,
    });
  },

  /** GET /api/v1/public/hosts/{hostname} — which tenant a client address belongs to. */
  lookupPublicHost(hostname: string, signal?: AbortSignal): Promise<PublicHostDto> {
    return apiFetch(`/public/hosts/${encodeURIComponent(hostname)}`, {
      schema: PublicHostDtoSchema,
      signal,
      skipUnauthorizedRedirect: true,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/auth/logout — sign out of a tenant staff member session. */
  tenantSignOut(tenantSlug: string): Promise<void> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/logout`, {
      method: "POST",
      schema: null,
    });
  },

  /** GET /api/v1/t/{tenantSlug}/me/access — tenant member access snapshot. */
  getTenantAccessSnapshot(tenantSlug: string, signal?: AbortSignal): Promise<AccessSnapshotDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/me/access`, {
      schema: AccessSnapshotDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/t/{tenantSlug}/access-context — tenant-scoped session identity & context. */
  getTenantAccessContext(
    tenantSlug: string,
    signal?: AbortSignal
  ): Promise<TenantPortalAccessContextDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/access-context`, {
      schema: TenantPortalAccessContextDtoSchema,
      signal,
      skipUnauthorizedRedirect: true,
    });
  },

  /** GET /api/v1/t/{tenantSlug}/invitations/preview?token=... — preview staff invitation. */
  previewInvitation(
    tenantSlug: string,
    token: string,
    signal?: AbortSignal
  ): Promise<InvitationPreviewDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/invitations/preview`, {
      query: { token },
      schema: InvitationPreviewDtoSchema,
      signal,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/invitations/accept — accept staff invitation and set password. */
  acceptInvitation(
    tenantSlug: string,
    body: AcceptTenantInvitationRequest
  ): Promise<AcceptInvitationResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/invitations/accept`, {
      method: "POST",
      body,
      schema: AcceptInvitationResponseDtoSchema,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/auth/forgot-password — request password reset for a tenant staff member. */
  tenantForgotPassword(
    tenantSlug: string,
    body: TenantMemberForgotPasswordRequest
  ): Promise<TenantForgotPasswordResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/forgot-password`, {
      method: "POST",
      body,
      schema: TenantForgotPasswordResponseSchema,
    });
  },

  /** POST /api/v1/t/{tenantSlug}/auth/reset-password — reset tenant staff member password with token. */
  tenantResetPassword(
    tenantSlug: string,
    body: TenantMemberResetPasswordRequest
  ): Promise<TenantResetPasswordResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/reset-password`, {
      method: "POST",
      body,
      schema: TenantResetPasswordResponseSchema,
    });
  },
};
