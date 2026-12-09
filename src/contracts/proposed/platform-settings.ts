// @upstream pending
// PROPOSED ADDITIONS TO qrew1 — Super Admin Platform Settings contract (Issue #88).
// Listed in src/contracts/AGENTS.md.
import { z } from "zod";
import { IsoDateTimeSchema } from "./office-common";

export const PLATFORM_SETTINGS_ERROR_CODES = {
  validationError: "VALIDATION_ERROR",
  settingLocked: "PLATFORM_SETTING_LOCKED",
} as const;

export const LOCKED_PLATFORM_SETTING_KEYS = [
  "mfaRequirement",
  "reauthForSensitiveActions",
  "revokeSessionsOnRoleChange",
  "platformRootDomain",
  "tenantSubdomainFormat",
  "customDomainVerificationRequired",
  "tlsEnforcement",
  "coreSecurityEventLogging",
  "sensitiveActionLogging",
  "adminAuditOwnActions",
] as const;

export type LockedPlatformSettingKey = (typeof LOCKED_PLATFORM_SETTING_KEYS)[number];

export const EDITABLE_PLATFORM_SETTING_KEYS = [
  "failedLoginLockoutThreshold",
  "passwordPolicy",
  "adminSessionLifetimeHours",
  "idleTimeoutMinutes",
  "concurrentSessionLimit",
  "auditLogRetentionDays",
  "accountRecoveryWindow",
  "legalHoldSupport",
  "tenantArchiveRetention",
] as const;

export type EditablePlatformSettingKey = (typeof EDITABLE_PLATFORM_SETTING_KEYS)[number];

export const PlatformSettingsDtoSchema = z.object({
  // Locked platform safety invariants (read-only)
  mfaRequirement: z.string(),
  reauthForSensitiveActions: z.string(),
  revokeSessionsOnRoleChange: z.string(),
  platformRootDomain: z.string(),
  tenantSubdomainFormat: z.string(),
  customDomainVerificationRequired: z.string(),
  tlsEnforcement: z.string(),
  coreSecurityEventLogging: z.string(),
  sensitiveActionLogging: z.string(),
  adminAuditOwnActions: z.string(),
  // Editable global platform policies
  failedLoginLockoutThreshold: z.number().int().min(1).max(20),
  passwordPolicy: z.string().trim().min(1).max(120),
  adminSessionLifetimeHours: z.number().int().min(1).max(168),
  idleTimeoutMinutes: z.number().int().min(5).max(1440),
  concurrentSessionLimit: z.number().int().min(1).max(20),
  auditLogRetentionDays: z.number().int().min(30).max(3650),
  accountRecoveryWindow: z.string().trim().min(1).max(120),
  legalHoldSupport: z.string().trim().min(1).max(80),
  tenantArchiveRetention: z.string().trim().min(1).max(120),
  updatedAt: IsoDateTimeSchema,
});

export type PlatformSettingsDto = z.infer<typeof PlatformSettingsDtoSchema>;

export const PlatformSettingsReadResponseSchema = PlatformSettingsDtoSchema.nullable();
export type PlatformSettingsReadResponse = z.infer<typeof PlatformSettingsReadResponseSchema>;

export const UpdatePlatformSettingsRequestSchema = z
  .object({
    failedLoginLockoutThreshold: z.number().int().min(1).max(20).optional(),
    passwordPolicy: z.string().trim().min(1).max(120).optional(),
    adminSessionLifetimeHours: z.number().int().min(1).max(168).optional(),
    idleTimeoutMinutes: z.number().int().min(5).max(1440).optional(),
    concurrentSessionLimit: z.number().int().min(1).max(20).optional(),
    auditLogRetentionDays: z.number().int().min(30).max(3650).optional(),
    accountRecoveryWindow: z.string().trim().min(1).max(120).optional(),
    legalHoldSupport: z.string().trim().min(1).max(80).optional(),
    tenantArchiveRetention: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    const hasField = EDITABLE_PLATFORM_SETTING_KEYS.some((key) => body[key] !== undefined);
    if (!hasField) {
      ctx.addIssue({
        code: "custom",
        message: "Provide at least one editable setting to update",
      });
    }
  });

export type UpdatePlatformSettingsRequest = z.infer<typeof UpdatePlatformSettingsRequestSchema>;
