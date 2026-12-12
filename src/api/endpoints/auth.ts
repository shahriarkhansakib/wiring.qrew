import {
  AccessContextDtoSchema,
  AccessSnapshotDtoSchema,
  BetterAuthSignInResponseSchema,
  DemoAuthPresetListResponseSchema,
  InvitationAcceptResponseDtoSchema,
  InvitationPreviewDtoSchema,
  TenantLoginResponseDtoSchema,
  type AccessContextDto,
  type AccessSnapshotDto,
  type BetterAuthSignInResponse,
  type DemoAuthPresetListResponse,
  type InvitationAcceptRequest,
  type InvitationAcceptResponseDto,
  type InvitationPreviewDto,
  type ResendVerificationEmailRequest,
  type SignInRequest,
  type TenantLoginRequest,
  type TenantLoginResponseDto,
} from "@/contracts";
import { apiFetch, authFetch } from "../client";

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

  /** POST /api/v1/t/{tenantSlug}/auth/login — sign in as a tenant staff member. */
  tenantSignIn(tenantSlug: string, body: TenantLoginRequest): Promise<TenantLoginResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/auth/login`, {
      method: "POST",
      body,
      schema: TenantLoginResponseDtoSchema,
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
    body: InvitationAcceptRequest
  ): Promise<InvitationAcceptResponseDto> {
    return apiFetch(`/t/${encodeURIComponent(tenantSlug)}/invitations/accept`, {
      method: "POST",
      body,
      schema: InvitationAcceptResponseDtoSchema,
    });
  },
};
