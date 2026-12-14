// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Authentication contracts for Better Auth sign-in, Qrew access context,
// tenant member auth, staff invitation acceptance, and mock-mode demo presets.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { AuthenticatedUserDtoSchema } from "../qrew1/auth";

export const SIGN_IN_PASSWORD_MIN_LENGTH = 1;
export const INVITATION_PASSWORD_MIN_LENGTH = 8;
export const AUTH_PASSWORD_MAX_LENGTH = 128;
export const AUTH_NAME_MIN_LENGTH = 2;
export const AUTH_NAME_MAX_LENGTH = 120;

export const AUTH_ERROR_CODES = {
  invalidCredentials: "INVALID_CREDENTIALS",
  emailNotVerified: "EMAIL_NOT_VERIFIED",
  platformMfaRequired: "PLATFORM_MFA_REQUIRED",
  invitationInvalid: "INVITATION_INVALID",
  invitationExpired: "INVITATION_EXPIRED",
} as const;

export const SignInRequestSchema = z
  .object({
    email: z.string().trim().email("Enter an email address in the format name@company.com."),
    password: z
      .string()
      .min(SIGN_IN_PASSWORD_MIN_LENGTH, "Password is required.")
      .max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type SignInRequest = z.infer<typeof SignInRequestSchema>;

/** Better Auth `POST /api/auth/sign-in/email` response (strips extra Better Auth fields). */
export const BetterAuthSignInResponseSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.string().email(),
    name: z.string().min(1),
    emailVerified: z.boolean().optional(),
  }),
  token: z.string().optional(),
  redirect: z.boolean().optional(),
});

export type BetterAuthSignInResponse = z.infer<typeof BetterAuthSignInResponseSchema>;

/** `POST /api/auth/send-verification-email` request body. */
export const ResendVerificationEmailRequestSchema = z
  .object({
    email: z.string().trim().email("Enter an email address in the format name@company.com."),
    callbackURL: z.string().min(1).optional(),
  })
  .strict();

export type ResendVerificationEmailRequest = z.infer<typeof ResendVerificationEmailRequestSchema>;

/** `GET /api/v1/access-context` response for universal post-sign-in routing. */
export const AccessContextDtoSchema = z.object({
  defaultRedirectPath: z.string().min(1),
  user: AuthenticatedUserDtoSchema.optional(),
  mfaRequired: z.boolean().optional(),
});

export type AccessContextDto = z.infer<typeof AccessContextDtoSchema>;

/** Member identity returned by `GET /api/v1/t/{tenantSlug}/access-context`. */
export const TenantAccessContextMemberSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1),
  roleName: z.string().optional(),
  roleKey: z.string().optional(),
});

export type TenantAccessContextMember = z.infer<typeof TenantAccessContextMemberSchema>;

/** `GET /api/v1/t/{tenantSlug}/access-context` response for tenant-scoped sessions. */
export const TenantAccessContextDtoSchema = z.object({
  authenticated: z.literal(true).optional(),
  tenantSlug: z.string().min(1).optional(),
  defaultRedirectPath: z.string().min(1).optional(),
  member: TenantAccessContextMemberSchema.optional(),
  user: AuthenticatedUserDtoSchema.optional(),
  mfaRequired: z.boolean().optional(),
});

export type TenantAccessContextDto = z.infer<typeof TenantAccessContextDtoSchema>;

/** Path params for `/api/v1/t/{tenantSlug}/...` auth endpoints. */
export const TenantAuthSlugParamsSchema = z.object({
  tenantSlug: z.string().min(1),
});

export type TenantAuthSlugParams = z.infer<typeof TenantAuthSlugParamsSchema>;

/** `POST /api/v1/t/{tenantSlug}/auth/login` request body. */
export const TenantLoginRequestSchema = SignInRequestSchema;

export type TenantLoginRequest = z.infer<typeof TenantLoginRequestSchema>;

/** `POST /api/v1/t/{tenantSlug}/auth/login` response body. */
export const TenantLoginResponseDtoSchema = z.object({
  authenticated: z.literal(true),
  tenantSlug: z.string().min(1),
  member: z.object({
    id: z.string().min(1),
    email: z.string().email(),
    name: z.string().min(1),
    roleName: z.string().optional(),
  }),
  defaultRedirectPath: z.string().min(1),
});

export type TenantLoginResponseDto = z.infer<typeof TenantLoginResponseDtoSchema>;

/** Query params for `GET /api/v1/t/{tenantSlug}/invitations/preview`. */
export const InvitationPreviewQuerySchema = z.object({
  token: z.string().min(1),
});

export type InvitationPreviewQuery = z.infer<typeof InvitationPreviewQuerySchema>;

/** `GET /api/v1/t/{tenantSlug}/invitations/preview` response body. */
export const InvitationPreviewDtoSchema = z.object({
  valid: z.boolean(),
  tenantSlug: z.string().min(1),
  tenantName: z.string().min(1),
  email: z.string().email(),
  roleName: z.string().min(1),
  officeName: z.string().nullable().optional(),
  expiresAt: z.string().min(1),
  invitedByName: z.string().nullable().optional(),
});

export type InvitationPreviewDto = z.infer<typeof InvitationPreviewDtoSchema>;

/** `POST /api/v1/t/{tenantSlug}/invitations/accept` request body. */
export const InvitationAcceptRequestSchema = z
  .object({
    token: z.string().min(1, "Invitation token is required."),
    name: z
      .string()
      .trim()
      .min(AUTH_NAME_MIN_LENGTH, "Please enter your full name (at least 2 characters).")
      .max(AUTH_NAME_MAX_LENGTH),
    password: z
      .string()
      .min(INVITATION_PASSWORD_MIN_LENGTH, "Password must be at least 8 characters.")
      .max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type InvitationAcceptRequest = z.infer<typeof InvitationAcceptRequestSchema>;

/** `POST /api/v1/t/{tenantSlug}/invitations/accept` response body. */
export const InvitationAcceptResponseDtoSchema = z.object({
  accepted: z.literal(true),
  tenantSlug: z.string().min(1),
  email: z.string().email(),
  signInPath: z.string().min(1),
});

export type InvitationAcceptResponseDto = z.infer<typeof InvitationAcceptResponseDtoSchema>;

/** Mock-only demo credential preset returned by `GET /api/v1/auth/demo-presets`. */
export const DemoAuthPresetDtoSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  title: z.string().min(1),
  indicatorClass: z.string().min(1),
  icon: z.string().optional(),
  email: z.string().email(),
  password: z.string().min(1),
  roleLabel: z.string().min(1),
  redirectPath: z.string().min(1),
});

export type DemoAuthPresetDto = z.infer<typeof DemoAuthPresetDtoSchema>;

export const DemoAuthPresetListResponseSchema = z.array(DemoAuthPresetDtoSchema);

export type DemoAuthPresetListResponse = z.infer<typeof DemoAuthPresetListResponseSchema>;

/** Better Auth `POST /api/auth/update-user` request body. */
export const BetterAuthUpdateUserRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Full name is required.")
      .max(AUTH_NAME_MAX_LENGTH, "Full name must be 120 characters or fewer."),
  })
  .strict();

export type BetterAuthUpdateUserRequest = z.infer<typeof BetterAuthUpdateUserRequestSchema>;

/** Better Auth `POST /api/auth/update-user` response body. */
export const BetterAuthUpdateUserResponseSchema = z.object({
  status: z.boolean().optional(),
  user: z
    .object({
      id: z.string().min(1),
      email: z.string().email(),
      name: z.string().min(1),
    })
    .optional(),
});

export type BetterAuthUpdateUserResponse = z.infer<typeof BetterAuthUpdateUserResponseSchema>;

/** Better Auth `POST /api/auth/change-password` request body. */
export const BetterAuthChangePasswordRequestSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current password is required.")
      .max(AUTH_PASSWORD_MAX_LENGTH),
    newPassword: z
      .string()
      .min(INVITATION_PASSWORD_MIN_LENGTH, "New password must be at least 8 characters long.")
      .max(AUTH_PASSWORD_MAX_LENGTH, "New password must be 128 characters or fewer."),
    revokeOtherSessions: z.boolean().optional(),
  })
  .strict();

export type BetterAuthChangePasswordRequest = z.infer<typeof BetterAuthChangePasswordRequestSchema>;

/** Better Auth `POST /api/auth/change-password` response body. */
export const BetterAuthChangePasswordResponseSchema = z.object({
  token: z.string().nullable().optional(),
  user: z
    .object({
      id: z.string().min(1),
      email: z.string().email(),
      name: z.string().min(1),
    })
    .optional(),
});

export type BetterAuthChangePasswordResponse = z.infer<
  typeof BetterAuthChangePasswordResponseSchema
>;
