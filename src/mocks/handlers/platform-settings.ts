import { HttpResponse, http } from "msw";
import {
  LOCKED_PLATFORM_SETTING_KEYS,
  PLATFORM_SETTINGS_ERROR_CODES as CODES,
  UpdatePlatformSettingsRequestSchema,
  type PlatformSettingsDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { nowIso, parseJsonBody } from "../office-state";

const SETTINGS_PATH = "*/api/v1/super-admin/platform-settings";

const settingsByDb = new WeakMap<DataStore, PlatformSettingsDto>();

function createDefaultPlatformSettings(): PlatformSettingsDto {
  return {
    mfaRequirement: "Mandatory",
    reauthForSensitiveActions: "Enabled",
    revokeSessionsOnRoleChange: "Enabled",
    platformRootDomain: "qrew.com",
    tenantSubdomainFormat: "<tenant>.qrew.com",
    customDomainVerificationRequired: "Yes",
    tlsEnforcement: "Mandatory",
    coreSecurityEventLogging: "Always on",
    sensitiveActionLogging: "Enabled",
    adminAuditOwnActions: "Mandatory",
    failedLoginLockoutThreshold: 5,
    passwordPolicy: "Strong (min 12 chars, mixed)",
    adminSessionLifetimeHours: 8,
    idleTimeoutMinutes: 30,
    concurrentSessionLimit: 1,
    auditLogRetentionDays: 365,
    accountRecoveryWindow: "TBD — pending policy decision",
    legalHoldSupport: "Planned",
    tenantArchiveRetention: "TBD",
    updatedAt: nowIso(),
  };
}

function getOrInitSettings(db: DataStore): PlatformSettingsDto {
  let current = settingsByDb.get(db);
  if (!current) {
    current = createDefaultPlatformSettings();
    settingsByDb.set(db, current);
  }
  return current;
}

/**
 * Super Admin → Platform Settings.
 * Permissions: `platform:settings:read` / `platform:settings:manage` (enforced in #3).
 */
export const platformSettingsHandlers = [
  http.get(SETTINGS_PATH, () => {
    if (currentMockControls().empty) {
      return HttpResponse.json(null);
    }
    const db = getMockDb();
    return HttpResponse.json(getOrInitSettings(db));
  }),

  http.patch(SETTINGS_PATH, async ({ request }) => {
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    if (typeof json.body === "object" && json.body !== null && !Array.isArray(json.body)) {
      const record = json.body as Record<string, unknown>;
      const lockedAttempted = LOCKED_PLATFORM_SETTING_KEYS.filter((key) =>
        Object.prototype.hasOwnProperty.call(record, key)
      );
      if (lockedAttempted.length > 0) {
        return errorResponse(
          409,
          CODES.settingLocked,
          "Locked platform safety policies cannot be modified",
          lockedAttempted.map((field) => ({
            field,
            message: "This platform safety policy is locked and cannot be modified",
          }))
        );
      }
    }

    const parsedBody = UpdatePlatformSettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const db = getMockDb();
    const current = getOrInitSettings(db);
    const updated: PlatformSettingsDto = {
      ...current,
      ...parsedBody.data,
      updatedAt: nowIso(),
    };
    settingsByDb.set(db, updated);

    const changedKeys = Object.keys(parsedBody.data).join(", ");
    db.addAuditLog(
      db.data.currentUser.name,
      "UPDATE",
      "Platform Settings",
      "platform",
      `Updated global platform settings (${changedKeys})`
    );
    db.save();
    notifyMockDbChanged();
    return HttpResponse.json(updated);
  }),
];
