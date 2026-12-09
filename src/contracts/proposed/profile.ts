// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — not in qrew1 yet.
// User Profile, Personal Appearance (bounded by TenantThemePackage), Password, and 2FA contracts (Issue #81).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { UuidV7Schema } from "../qrew1/common";
import {
  ThemeColorModeSchema,
  ThemeFeatureFlagsSchema,
  ThemePresetDtoSchema,
} from "./theme-packages";

export const PROFILE_ERROR_CODES = {
  profileNotFound: "PROFILE_NOT_FOUND",
  emailAlreadyRegistered: "EMAIL_ALREADY_REGISTERED",
  invalidCurrentPassword: "INVALID_CURRENT_PASSWORD",
  twoFactorAlreadyEnabled: "TWO_FACTOR_ALREADY_ENABLED",
  twoFactorNotEnrolled: "TWO_FACTOR_NOT_ENROLLED",
  twoFactorNotEnabled: "TWO_FACTOR_NOT_ENABLED",
  invalidTwoFactorCode: "INVALID_TWO_FACTOR_CODE",
  appearanceFeatureDisabled: "APPEARANCE_FEATURE_DISABLED",
} as const;

export const ProfileWorkspaceSchema = z.enum([
  "landing",
  "tenant-landing",
  "qrew-account",
  "platform",
  "super-admin",
  "tenant",
  "tenant-super-admin",
  "office-config",
  "office",
  "office-admin",
  "department",
  "member",
  "ui-components",
]);

export type ProfileWorkspace = z.infer<typeof ProfileWorkspaceSchema>;

export const ProfileContextQuerySchema = z
  .object({
    workspace: ProfileWorkspaceSchema.optional(),
    tenantId: UuidV7Schema.optional(),
    officeId: UuidV7Schema.optional(),
    deptId: UuidV7Schema.optional(),
    userId: UuidV7Schema.optional(),
  })
  .strict();

export type ProfileContextQuery = z.infer<typeof ProfileContextQuerySchema>;

export const ProfileNavigationContextDtoSchema = z.object({
  workspace: ProfileWorkspaceSchema,
  workspaceTitle: z.string().min(1),
  backHref: z.string().min(1),
  tenantId: UuidV7Schema.nullable(),
  tenantName: z.string().nullable(),
  scopeId: z.string().min(1),
});

export type ProfileNavigationContextDto = z.infer<typeof ProfileNavigationContextDtoSchema>;

export const ProfileDtoSchema = z.object({
  id: UuidV7Schema,
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string(),
  address: z.string(),
  bio: z.string(),
  role: z.string().min(1),
  operationalStatus: z.string().min(1),
  avatar: z.string().min(1),
  avatarBg: z.string().min(1),
  photo: z.string().nullable(),
  twoFactorEnabled: z.boolean(),
  hasCustomOverrides: z.boolean(),
  navigation: ProfileNavigationContextDtoSchema,
  updatedAt: z.string(),
});

export type ProfileDto = z.infer<typeof ProfileDtoSchema>;

/** `GET /api/v1/profile` response (`null` when `?mock_empty=1`). */
export const ProfileReadResponseSchema = ProfileDtoSchema.nullable();
export type ProfileReadResponse = z.infer<typeof ProfileReadResponseSchema>;

export const UpdateProfileRequestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Full name is required.")
      .max(120, "Full name must be 120 characters or fewer."),
    email: z
      .string()
      .trim()
      .email("Enter an email address in the format name@company.com.")
      .max(160, "Email address must be 160 characters or fewer."),
    phone: z.string().trim().max(40, "Phone number must be 40 characters or fewer.").optional(),
    address: z.string().trim().max(200, "Address must be 200 characters or fewer.").optional(),
    bio: z.string().trim().max(500, "Bio must be 500 characters or fewer.").optional(),
    avatarBg: z.string().trim().min(1).max(64).optional(),
    photo: z
      .string()
      .max(2_000_000, "Avatar image is too large.")
      .refine(
        (val) =>
          val === "" ||
          /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
          /^https?:\/\//i.test(val),
        "Avatar photo must be a PNG, JPEG, or WebP image.",
      )
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const ChangePasswordRequestSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required.").max(128),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters long.")
      .max(128, "New password must be 128 characters or fewer."),
    confirmPassword: z.string().min(1, "Please confirm your new password.").max(128),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.newPassword !== body.confirmPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: "New password and confirmation do not match.",
      });
    }
    if (body.currentPassword && body.newPassword === body.currentPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["newPassword"],
        message: "New password must be different from your current password.",
      });
    }
  });

export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const ChangePasswordResponseSchema = z.object({
  updated: z.literal(true),
  updatedAt: z.string(),
});

export type ChangePasswordResponse = z.infer<typeof ChangePasswordResponseSchema>;

export const TwoFactorEnrollResponseSchema = z.object({
  enrollmentId: UuidV7Schema,
  otpauthUri: z.string().min(1),
  manualKey: z.string().min(1),
  expiresAt: z.string(),
});

export type TwoFactorEnrollResponse = z.infer<typeof TwoFactorEnrollResponseSchema>;

export const TwoFactorConfirmRequestSchema = z
  .object({
    code: z
      .string()
      .transform((value) => value.replace(/\s+/g, ""))
      .pipe(
        z
          .string()
          .regex(/^\d{6}$/, "Please enter the 6-digit verification code from your authenticator app."),
      ),
  })
  .strict();

export type TwoFactorConfirmRequest = z.infer<typeof TwoFactorConfirmRequestSchema>;

export const TwoFactorConfirmResponseSchema = z.object({
  enabled: z.literal(true),
  backupCodes: z.array(z.string().min(1)).min(1),
  updatedAt: z.string(),
});

export type TwoFactorConfirmResponse = z.infer<typeof TwoFactorConfirmResponseSchema>;

export const TwoFactorBackupCodesResponseSchema = z.object({
  backupCodes: z.array(z.string().min(1)),
});

export type TwoFactorBackupCodesResponse = z.infer<typeof TwoFactorBackupCodesResponseSchema>;

export const TwoFactorDisableResponseSchema = z.object({
  enabled: z.literal(false),
  updatedAt: z.string(),
});

export type TwoFactorDisableResponse = z.infer<typeof TwoFactorDisableResponseSchema>;

export const PersonalThemePresetDtoSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  description: z.string(),
  isBuiltIn: z.boolean(),
  basedOnId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  seeds: z.record(z.string(), z.unknown()),
  overrides: z
    .object({
      light: z.record(z.string(), z.string()).optional(),
      dark: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
});

export type PersonalThemePresetDto = z.infer<typeof PersonalThemePresetDtoSchema>;

export const PersonalThemeRuleDtoSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(80),
  matchType: z.enum(["workspace", "prefix", "exact"]),
  pattern: z.string().min(1).max(160),
  presetId: z.string().min(1),
  mode: z.enum(["inherit", "auto", "light", "dark"]),
  enabled: z.boolean(),
});

export type PersonalThemeRuleDto = z.infer<typeof PersonalThemeRuleDtoSchema>;

export const PersonalAppearanceOverrideDtoSchema = z.object({
  presetId: z.string().min(1).nullable(),
  customPresets: z.array(PersonalThemePresetDtoSchema),
  customRules: z.array(PersonalThemeRuleDtoSchema),
  useCustomRules: z.boolean(),
});

export type PersonalAppearanceOverrideDto = z.infer<typeof PersonalAppearanceOverrideDtoSchema>;

export const ProfileAppearanceDtoSchema = z.object({
  scopeId: z.string().min(1),
  tenantId: UuidV7Schema.nullable(),
  tenantName: z.string().nullable(),
  globalMode: ThemeColorModeSchema.nullable(),
  preference: PersonalAppearanceOverrideDtoSchema,
  bundledPresetIds: z.array(z.string().min(1)),
  packagePresets: z.array(ThemePresetDtoSchema),
  effectiveFeatures: ThemeFeatureFlagsSchema,
  hasPersonalOverride: z.boolean(),
  updatedAt: z.string(),
});

export type ProfileAppearanceDto = z.infer<typeof ProfileAppearanceDtoSchema>;

/** `GET /api/v1/profile/appearance` response (`null` when `?mock_empty=1`). */
export const ProfileAppearanceReadResponseSchema = ProfileAppearanceDtoSchema.nullable();
export type ProfileAppearanceReadResponse = z.infer<typeof ProfileAppearanceReadResponseSchema>;

export const UpdateProfileAppearanceRequestSchema = z
  .object({
    globalMode: ThemeColorModeSchema.nullable().optional(),
    presetId: z.string().min(1).nullable().optional(),
    customPresets: z.array(PersonalThemePresetDtoSchema).max(50).optional(),
    customRules: z.array(PersonalThemeRuleDtoSchema).max(50).optional(),
    useCustomRules: z.boolean().optional(),
  })
  .strict();

export type UpdateProfileAppearanceRequest = z.infer<typeof UpdateProfileAppearanceRequestSchema>;
