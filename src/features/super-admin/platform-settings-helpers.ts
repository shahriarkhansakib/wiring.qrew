import type {
  EditablePlatformSettingKey,
  LockedPlatformSettingKey,
  PlatformSettingsDto,
  UpdatePlatformSettingsRequest,
} from "@/contracts";
import { terms } from "@/lib/terms";

export type PlatformSettingKey = LockedPlatformSettingKey | EditablePlatformSettingKey;

export type PlatformSettingFieldMeta =
  | {
      key: LockedPlatformSettingKey;
      label: string;
      hint: string;
      locked: true;
      formatValue: (settings: PlatformSettingsDto) => string;
    }
  | {
      key: EditablePlatformSettingKey;
      label: string;
      hint: string;
      locked: false;
      inputType: "number" | "text";
      min?: number;
      max?: number;
      maxLength?: number;
      boundsHint: string;
      formatValue: (settings: PlatformSettingsDto) => string;
    };

export interface PlatformSettingsSectionMeta {
  id: string;
  title: string;
  fields: readonly PlatformSettingFieldMeta[];
}

export const PLATFORM_SETTINGS_SECTIONS: readonly PlatformSettingsSectionMeta[] = [
  {
    id: "security",
    title: "Security & Authentication",
    fields: [
      {
        key: "mfaRequirement",
        label: "MFA Requirement",
        hint: "Mandatory for all platform admins",
        locked: true,
        formatValue: (s) => s.mfaRequirement,
      },
      {
        key: "reauthForSensitiveActions",
        label: "Reauthentication for sensitive actions",
        hint: "Step-up auth required",
        locked: true,
        formatValue: (s) => s.reauthForSensitiveActions,
      },
      {
        key: "failedLoginLockoutThreshold",
        label: "Failed login lockout threshold",
        hint: "Attempts before lockout",
        locked: false,
        inputType: "number",
        min: 1,
        max: 20,
        boundsHint: "Integer between 1 and 20 attempts",
        formatValue: (s) =>
          `${s.failedLoginLockoutThreshold} ${s.failedLoginLockoutThreshold === 1 ? "attempt" : "attempts"}`,
      },
      {
        key: "passwordPolicy",
        label: "Password policy",
        hint: "Complexity requirements",
        locked: false,
        inputType: "text",
        maxLength: 120,
        boundsHint: "1–120 characters",
        formatValue: (s) => s.passwordPolicy,
      },
    ],
  },
  {
    id: "sessions",
    title: "Sessions & Access Safety",
    fields: [
      {
        key: "adminSessionLifetimeHours",
        label: "Admin session lifetime",
        hint: "Maximum session duration",
        locked: false,
        inputType: "number",
        min: 1,
        max: 168,
        boundsHint: "Integer between 1 and 168 hours",
        formatValue: (s) =>
          `${s.adminSessionLifetimeHours} ${s.adminSessionLifetimeHours === 1 ? "hour" : "hours"}`,
      },
      {
        key: "idleTimeoutMinutes",
        label: "Idle timeout",
        hint: "Inactivity before session ends",
        locked: false,
        inputType: "number",
        min: 5,
        max: 1440,
        boundsHint: "Integer between 5 and 1,440 minutes",
        formatValue: (s) =>
          `${s.idleTimeoutMinutes} ${s.idleTimeoutMinutes === 1 ? "minute" : "minutes"}`,
      },
      {
        key: "revokeSessionsOnRoleChange",
        label: "Revoke sessions on role change",
        hint: "Force re-login after role changes",
        locked: true,
        formatValue: (s) => s.revokeSessionsOnRoleChange,
      },
      {
        key: "concurrentSessionLimit",
        label: "Concurrent session limit",
        hint: "Per administrator account",
        locked: false,
        inputType: "number",
        min: 1,
        max: 20,
        boundsHint: "Integer between 1 and 20 concurrent sessions",
        formatValue: (s) =>
          s.concurrentSessionLimit === 1
            ? "1 (enforced)"
            : `${s.concurrentSessionLimit} concurrent`,
      },
    ],
  },
  {
    id: "domains",
    title: "Platform Domains & Custom Domains",
    fields: [
      {
        key: "platformRootDomain",
        label: "Platform root domain",
        hint: "Read-only",
        locked: true,
        formatValue: (s) => s.platformRootDomain,
      },
      {
        key: "tenantSubdomainFormat",
        label: `${terms.Tenant} subdomain format`,
        hint: "Naming convention enforced",
        locked: true,
        formatValue: (s) => s.tenantSubdomainFormat,
      },
      {
        key: "customDomainVerificationRequired",
        label: "Custom domain verification required",
        hint: "DNS verification before activation",
        locked: true,
        formatValue: (s) => s.customDomainVerificationRequired,
      },
      {
        key: "tlsEnforcement",
        label: "TLS enforcement",
        hint: "All traffic must use TLS",
        locked: true,
        formatValue: (s) => s.tlsEnforcement,
      },
    ],
  },
  {
    id: "audit",
    title: "Audit & Logging",
    fields: [
      {
        key: "coreSecurityEventLogging",
        label: "Core security event logging",
        hint: "Cannot be disabled",
        locked: true,
        formatValue: (s) => s.coreSecurityEventLogging,
      },
      {
        key: "sensitiveActionLogging",
        label: "Sensitive action logging",
        hint: "Actor, before/after values, outcome",
        locked: true,
        formatValue: (s) => s.sensitiveActionLogging,
      },
      {
        key: "auditLogRetentionDays",
        label: "Audit log retention",
        hint: "Default retention period",
        locked: false,
        inputType: "number",
        min: 30,
        max: 3650,
        boundsHint: "Integer between 30 and 3,650 days",
        formatValue: (s) => `${s.auditLogRetentionDays} days`,
      },
      {
        key: "adminAuditOwnActions",
        label: "Admin audit own actions",
        hint: "Self-actions are always logged",
        locked: true,
        formatValue: (s) => s.adminAuditOwnActions,
      },
    ],
  },
  {
    id: "retention",
    title: "Data Retention & Recovery",
    fields: [
      {
        key: "accountRecoveryWindow",
        label: "Account recovery window",
        hint: "Time to restore after deletion",
        locked: false,
        inputType: "text",
        maxLength: 120,
        boundsHint: "1–120 characters",
        formatValue: (s) => s.accountRecoveryWindow,
      },
      {
        key: "legalHoldSupport",
        label: "Legal hold support",
        hint: "Prevent purge during active holds",
        locked: false,
        inputType: "text",
        maxLength: 80,
        boundsHint: "1–80 characters",
        formatValue: (s) => s.legalHoldSupport,
      },
      {
        key: "tenantArchiveRetention",
        label: `${terms.Tenant} archive retention`,
        hint: "Post-deletion data window",
        locked: false,
        inputType: "text",
        maxLength: 120,
        boundsHint: "1–120 characters",
        formatValue: (s) => s.tenantArchiveRetention,
      },
    ],
  },
];

const EDITABLE_FIELD_MAP = new Map<
  EditablePlatformSettingKey,
  Extract<PlatformSettingFieldMeta, { locked: false }>
>();

for (const section of PLATFORM_SETTINGS_SECTIONS) {
  for (const field of section.fields) {
    if (!field.locked) {
      EDITABLE_FIELD_MAP.set(field.key, field);
    }
  }
}

export type PlatformSettingsDraftOverrides = Partial<Record<EditablePlatformSettingKey, string>>;

export function getEditableSettingFieldMeta(
  key: EditablePlatformSettingKey
): Extract<PlatformSettingFieldMeta, { locked: false }> | undefined {
  return EDITABLE_FIELD_MAP.get(key);
}

export function getSettingInputValue(
  settings: PlatformSettingsDto,
  overrides: PlatformSettingsDraftOverrides,
  key: EditablePlatformSettingKey
): string {
  const override = overrides[key];
  return override !== undefined ? override : String(settings[key]);
}

export function buildSettingsPatchPayload(
  settings: PlatformSettingsDto,
  overrides: PlatformSettingsDraftOverrides
): {
  patch: UpdatePlatformSettingsRequest;
  changedKeys: EditablePlatformSettingKey[];
  fieldErrors: Record<string, string>;
} {
  const patch: Record<string, string | number> = {};
  const changedKeys: EditablePlatformSettingKey[] = [];
  const fieldErrors: Record<string, string> = {};

  for (const [rawKey, rawValue] of Object.entries(overrides)) {
    const key = rawKey as EditablePlatformSettingKey;
    if (rawValue === undefined) continue;
    const meta = EDITABLE_FIELD_MAP.get(key);
    if (!meta) continue;

    const trimmed = rawValue.trim();
    if (meta.inputType === "number") {
      if (!trimmed || !/^-?\d+$/.test(trimmed)) {
        fieldErrors[key] = `Enter a whole number (${meta.boundsHint}).`;
        continue;
      }
      const num = Number(trimmed);
      if (
        !Number.isInteger(num) ||
        (meta.min !== undefined && num < meta.min) ||
        (meta.max !== undefined && num > meta.max)
      ) {
        fieldErrors[key] = `Value must be ${meta.boundsHint.toLowerCase()}.`;
        continue;
      }
      if (num !== settings[key]) {
        patch[key] = num;
        changedKeys.push(key);
      }
    } else {
      if (trimmed.length === 0) {
        fieldErrors[key] = "Value cannot be empty.";
        continue;
      }
      if (meta.maxLength !== undefined && trimmed.length > meta.maxLength) {
        fieldErrors[key] = `Maximum ${meta.maxLength} characters.`;
        continue;
      }
      if (trimmed !== settings[key]) {
        patch[key] = trimmed;
        changedKeys.push(key);
      }
    }
  }

  return {
    patch: patch as UpdatePlatformSettingsRequest,
    changedKeys,
    fieldErrors,
  };
}
