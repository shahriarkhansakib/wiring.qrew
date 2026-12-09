import {
  ChangePasswordResponseSchema,
  ProfileAppearanceDtoSchema,
  ProfileAppearanceReadResponseSchema,
  ProfileDtoSchema,
  ProfileReadResponseSchema,
  TwoFactorBackupCodesResponseSchema,
  TwoFactorConfirmResponseSchema,
  TwoFactorDisableResponseSchema,
  TwoFactorEnrollResponseSchema,
  type ChangePasswordRequest,
  type ChangePasswordResponse,
  type ProfileAppearanceDto,
  type ProfileAppearanceReadResponse,
  type ProfileContextQuery,
  type ProfileDto,
  type ProfileReadResponse,
  type TwoFactorBackupCodesResponse,
  type TwoFactorConfirmRequest,
  type TwoFactorConfirmResponse,
  type TwoFactorDisableResponse,
  type TwoFactorEnrollResponse,
  type UpdateProfileAppearanceRequest,
  type UpdateProfileRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function buildContextQuery(ctx: ProfileContextQuery = {}): Record<string, string | undefined> {
  return {
    workspace: ctx.workspace,
    tenantId: ctx.tenantId,
    officeId: ctx.officeId,
    deptId: ctx.deptId,
    userId: ctx.userId,
  };
}

/** Personal Profile, Appearance, Password, and 2FA endpoints (`/api/v1/profile/*`). */
export const profileApi = {
  /** GET /api/v1/profile */
  get(ctx: ProfileContextQuery = {}, signal?: AbortSignal): Promise<ProfileReadResponse> {
    return apiFetch("/profile", {
      query: buildContextQuery(ctx),
      schema: ProfileReadResponseSchema,
      signal,
    });
  },

  /** PATCH /api/v1/profile */
  update(body: UpdateProfileRequest, ctx: ProfileContextQuery = {}): Promise<ProfileDto> {
    return apiFetch("/profile", {
      method: "PATCH",
      query: buildContextQuery(ctx),
      body,
      schema: ProfileDtoSchema,
    });
  },

  /** DELETE /api/v1/profile */
  reset(ctx: ProfileContextQuery = {}): Promise<ProfileDto> {
    return apiFetch("/profile", {
      method: "DELETE",
      query: buildContextQuery(ctx),
      schema: ProfileDtoSchema,
    });
  },

  /** POST /api/v1/profile/password */
  changePassword(
    body: ChangePasswordRequest,
    ctx: ProfileContextQuery = {},
  ): Promise<ChangePasswordResponse> {
    return apiFetch("/profile/password", {
      method: "POST",
      query: buildContextQuery(ctx),
      body,
      schema: ChangePasswordResponseSchema,
    });
  },

  /** POST /api/v1/profile/two-factor/enroll */
  enrollTwoFactor(ctx: ProfileContextQuery = {}): Promise<TwoFactorEnrollResponse> {
    return apiFetch("/profile/two-factor/enroll", {
      method: "POST",
      query: buildContextQuery(ctx),
      schema: TwoFactorEnrollResponseSchema,
    });
  },

  /** POST /api/v1/profile/two-factor/confirm */
  confirmTwoFactor(
    body: TwoFactorConfirmRequest,
    ctx: ProfileContextQuery = {},
  ): Promise<TwoFactorConfirmResponse> {
    return apiFetch("/profile/two-factor/confirm", {
      method: "POST",
      query: buildContextQuery(ctx),
      body,
      schema: TwoFactorConfirmResponseSchema,
    });
  },

  /** GET /api/v1/profile/two-factor/backup-codes */
  getBackupCodes(
    ctx: ProfileContextQuery = {},
    signal?: AbortSignal,
  ): Promise<TwoFactorBackupCodesResponse> {
    return apiFetch("/profile/two-factor/backup-codes", {
      query: buildContextQuery(ctx),
      schema: TwoFactorBackupCodesResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/profile/two-factor/disable */
  disableTwoFactor(ctx: ProfileContextQuery = {}): Promise<TwoFactorDisableResponse> {
    return apiFetch("/profile/two-factor/disable", {
      method: "POST",
      query: buildContextQuery(ctx),
      schema: TwoFactorDisableResponseSchema,
    });
  },

  /** GET /api/v1/profile/appearance */
  getAppearance(
    ctx: ProfileContextQuery = {},
    signal?: AbortSignal,
  ): Promise<ProfileAppearanceReadResponse> {
    return apiFetch("/profile/appearance", {
      query: buildContextQuery(ctx),
      schema: ProfileAppearanceReadResponseSchema,
      signal,
    });
  },

  /** PUT /api/v1/profile/appearance */
  updateAppearance(
    body: UpdateProfileAppearanceRequest,
    ctx: ProfileContextQuery = {},
  ): Promise<ProfileAppearanceDto> {
    return apiFetch("/profile/appearance", {
      method: "PUT",
      query: buildContextQuery(ctx),
      body,
      schema: ProfileAppearanceDtoSchema,
    });
  },

  /** POST /api/v1/profile/appearance/reset */
  resetAppearance(ctx: ProfileContextQuery = {}): Promise<ProfileAppearanceDto> {
    return apiFetch("/profile/appearance/reset", {
      method: "POST",
      query: buildContextQuery(ctx),
      schema: ProfileAppearanceDtoSchema,
    });
  },
};
