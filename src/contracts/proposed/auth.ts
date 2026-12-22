// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// Authentication contracts for Better Auth sign-in, Qrew access context,
// tenant member auth, staff invitation acceptance, and mock-mode demo presets.
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";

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
  invalidTwoFactorCode: "INVALID_TWO_FACTOR_AUTHENTICATION",
  invalidCode: "INVALID_CODE",
  invalidTwoFactorCookie: "INVALID_TWO_FACTOR_COOKIE",
  invalidBackupCode: "INVALID_BACKUP_CODE",
  tooManyAttempts: "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE",
  accountTemporarilyLocked: "ACCOUNT_TEMPORARILY_LOCKED",
  invalidPassword: "INVALID_PASSWORD",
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

/** Better Auth `POST /api/auth/sign-in/email` success response (strips extra Better Auth fields). */
export const BetterAuthSignInSuccessResponseSchema = z.object({
  user: z.object({
    id: z.string().min(1),
    email: z.string().email(),
    name: z.string().min(1),
    emailVerified: z.boolean().optional(),
  }),
  token: z.string().optional(),
  redirect: z.boolean().optional(),
});

export type BetterAuthSignInSuccessResponse = z.infer<typeof BetterAuthSignInSuccessResponseSchema>;

/** Better Auth `POST /api/auth/sign-in/email` two-factor challenge response (no session yet). */
export const BetterAuthTwoFactorRedirectResponseSchema = z.object({
  twoFactorRedirect: z.literal(true),
});

export type BetterAuthTwoFactorRedirectResponse = z.infer<
  typeof BetterAuthTwoFactorRedirectResponseSchema
>;

/** Better Auth `POST /api/auth/sign-in/email` response (session or 2FA challenge). */
export const BetterAuthSignInResponseSchema = z.union([
  BetterAuthTwoFactorRedirectResponseSchema,
  BetterAuthSignInSuccessResponseSchema,
]);

export type BetterAuthSignInResponse = z.infer<typeof BetterAuthSignInResponseSchema>;

/** Better Auth `POST /api/auth/two-factor/enable` request body. */
export const BetterAuthTwoFactorEnableRequestSchema = z
  .object({
    password: z.string().min(1, "Password is required.").max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type BetterAuthTwoFactorEnableRequest = z.infer<
  typeof BetterAuthTwoFactorEnableRequestSchema
>;

/** Better Auth `POST /api/auth/two-factor/enable` response body. */
export const BetterAuthTwoFactorEnableResponseSchema = z.object({
  totpURI: z.string().min(1),
  backupCodes: z.array(z.string().min(1)),
});

export type BetterAuthTwoFactorEnableResponse = z.infer<
  typeof BetterAuthTwoFactorEnableResponseSchema
>;

/** Better Auth `POST /api/auth/two-factor/verify-totp` request body. */
export const BetterAuthTwoFactorVerifyTotpRequestSchema = z
  .object({
    code: z
      .string()
      .transform((value) => value.replace(/\s+/g, ""))
      .pipe(
        z
          .string()
          .regex(/^\d{6}$/, "Please enter the 6-digit verification code from your authenticator app."),
      ),
    trustDevice: z.boolean().optional(),
  })
  .strict();

export type BetterAuthTwoFactorVerifyTotpRequest = z.infer<
  typeof BetterAuthTwoFactorVerifyTotpRequestSchema
>;

/** Better Auth `POST /api/auth/two-factor/verify-backup-code` request body. */
export const BetterAuthTwoFactorVerifyBackupCodeRequestSchema = z
  .object({
    code: z.string().trim().min(1, "Enter a backup recovery code.").max(64),
    trustDevice: z.boolean().optional(),
  })
  .strict();

export type BetterAuthTwoFactorVerifyBackupCodeRequest = z.infer<
  typeof BetterAuthTwoFactorVerifyBackupCodeRequestSchema
>;

/** Better Auth `POST /api/auth/two-factor/verify-totp` & `verify-backup-code` response body. */
export const BetterAuthTwoFactorVerifyResponseSchema = z.object({
  token: z.string().nullable().optional(),
  user: z
    .object({
      id: z.string().min(1),
      email: z.string().email(),
      name: z.string().min(1),
      emailVerified: z.boolean().optional(),
    })
    .optional(),
  session: z.unknown().optional(),
  status: z.boolean().optional(),
});

export type BetterAuthTwoFactorVerifyResponse = z.infer<
  typeof BetterAuthTwoFactorVerifyResponseSchema
>;

/** Better Auth `POST /api/auth/two-factor/disable` request body. */
export const BetterAuthTwoFactorDisableRequestSchema = z
  .object({
    password: z.string().min(1, "Password is required.").max(AUTH_PASSWORD_MAX_LENGTH),
  })
  .strict();

export type BetterAuthTwoFactorDisableRequest = z.infer<
  typeof BetterAuthTwoFactorDisableRequestSchema
>;

/** Better Auth `POST /api/auth/two-factor/disable` response body. */
export const BetterAuthTwoFactorDisableResponseSchema = z.object({
  status: z.boolean().optional(),
});

export type BetterAuthTwoFactorDisableResponse = z.infer<
  typeof BetterAuthTwoFactorDisableResponseSchema
>;

/** `POST /api/auth/send-verification-email` request body. */
export const ResendVerificationEmailRequestSchema = z
  .object({
    email: z.string().trim().email("Enter an email address in the format name@company.com."),
    callbackURL: z.string().min(1).optional(),
  })
  .strict();

export type ResendVerificationEmailRequest = z.infer<typeof ResendVerificationEmailRequestSchema>;

/** Path params for `/api/v1/t/{tenantSlug}/...` auth endpoints. */
export const TenantAuthSlugParamsSchema = z.object({
  tenantSlug: z.string().min(1),
});

export type TenantAuthSlugParams = z.infer<typeof TenantAuthSlugParamsSchema>;

/** Query params for `GET /api/v1/t/{tenantSlug}/invitations/preview`. */
export const InvitationPreviewQuerySchema = z.object({
  token: z.string().min(1),
});

export type InvitationPreviewQuery = z.infer<typeof InvitationPreviewQuerySchema>;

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
