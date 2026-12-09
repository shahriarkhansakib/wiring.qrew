import React from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ApiError, createQueryClient, queryKeys } from "@/api";
import { UiFeedbackProvider } from "@/components/providers/UiFeedbackProvider";
import type {
  PlatformRoleSummaryDto,
  PlatformSettingsDto,
  PlatformUserDto,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { SuperAdminPlatformAccessView } from "../SuperAdminPlatformAccessView";
import { SuperAdminPlatformSettingsView } from "../SuperAdminPlatformSettingsView";
import {
  computePlatformAccessMetrics,
  filterPlatformUsers,
  formatPlatformUserDate,
  parseApiFormErrors,
} from "../platform-access-helpers";
import {
  buildSettingsPatchPayload,
  getSettingInputValue,
} from "../platform-settings-helpers";

const SAMPLE_USERS: PlatformUserDto[] = [
  {
    id: SEED_IDS.user.sakib,
    name: "Sakib",
    email: "sakib@qrew.io",
    platformRole: "Platform Owner",
    mfaEnrolled: true,
    status: "active",
    tenantCount: 0,
    createdAt: "2026-08-01T00:00:00.000Z",
  },
  {
    id: SEED_IDS.user.mina,
    name: "Mina Chowdhury",
    email: "mina@qrew.io",
    platformRole: "Platform Admin",
    mfaEnrolled: true,
    status: "active",
    tenantCount: 1,
    createdAt: "2026-08-15T00:00:00.000Z",
  },
  {
    id: SEED_IDS.user.jack,
    name: "Jack Rahman",
    email: "jack@qrew.io",
    platformRole: "Platform User",
    mfaEnrolled: true,
    status: "suspended",
    tenantCount: 2,
    createdAt: "2026-09-01T00:00:00.000Z",
  },
];

const SAMPLE_ROLES: PlatformRoleSummaryDto[] = [
  {
    id: "77ae9c7c-ea41-7b6f-a493-bc6b22753819",
    name: "Platform Owner",
    description: "Root platform authority",
    permissions: ["platform:manage"],
  },
  {
    id: "60536463-e227-7999-b1c0-f7025e6587c1",
    name: "Platform Admin",
    description: "Operational platform administrator",
    permissions: ["tenant:view"],
  },
];

const SAMPLE_SETTINGS: PlatformSettingsDto = {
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
  updatedAt: "2026-12-09T00:00:00.000Z",
};

function renderAccessView(users?: PlatformUserDto[], roles?: PlatformRoleSummaryDto[]): string {
  const client = createQueryClient();
  if (users !== undefined) {
    client.setQueryData(queryKeys.superAdmin.platformAccess.users(), users);
  }
  if (roles !== undefined) {
    client.setQueryData(queryKeys.superAdmin.platformAccess.roles(), roles);
  }
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        UiFeedbackProvider,
        null,
        React.createElement(SuperAdminPlatformAccessView)
      )
    )
  );
}

function renderSettingsView(settings?: PlatformSettingsDto | null): string {
  const client = createQueryClient();
  if (settings !== undefined) {
    client.setQueryData(queryKeys.superAdmin.platformSettings.detail(), settings);
  }
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        UiFeedbackProvider,
        null,
        React.createElement(SuperAdminPlatformSettingsView)
      )
    )
  );
}

describe("Super Admin Platform Access & Settings", () => {
  describe("happy paths", () => {
    it("computes administrator metrics and filters by search query and role", () => {
      expect(computePlatformAccessMetrics(SAMPLE_USERS)).toEqual({
        totalCount: 3,
        ownerCount: 1,
        mfaEnrolledCount: 3,
        activeCount: 2,
        suspendedCount: 1,
      });

      expect(filterPlatformUsers(SAMPLE_USERS, "mina", "")).toHaveLength(1);
      expect(filterPlatformUsers(SAMPLE_USERS, "", "Platform Owner")).toEqual([SAMPLE_USERS[0]]);
      expect(formatPlatformUserDate("2026-08-01T00:00:00.000Z")).toBe("2026-08-01");
    });

    it("builds partial settings PATCH payloads only for changed fields", () => {
      const result = buildSettingsPatchPayload(SAMPLE_SETTINGS, {
        failedLoginLockoutThreshold: "7",
        idleTimeoutMinutes: "30",
        accountRecoveryWindow: "30 days",
      });
      expect(result.fieldErrors).toEqual({});
      expect(result.changedKeys).toEqual([
        "failedLoginLockoutThreshold",
        "accountRecoveryWindow",
      ]);
      expect(result.patch).toEqual({
        failedLoginLockoutThreshold: 7,
        accountRecoveryWindow: "30 days",
      });
    });

    it("renders populated Platform Access and Platform Settings views cleanly", () => {
      const accessHtml = renderAccessView(SAMPLE_USERS, SAMPLE_ROLES);
      expect(accessHtml).toContain("Platform Access");
      expect(accessHtml).toContain("Sakib");
      expect(accessHtml).toContain("Mina Chowdhury");
      expect(accessHtml).toContain("Safety Constraints");

      const settingsHtml = renderSettingsView(SAMPLE_SETTINGS);
      expect(settingsHtml).toContain("Platform Settings");
      expect(settingsHtml).toContain("Security &amp; Authentication");
      expect(settingsHtml).toContain("5 attempts");
      expect(settingsHtml).toContain("LOCKED");
    });
  });

  describe("edge cases", () => {
    it("handles empty user lists, long Unicode names, and unedited server updates", () => {
      expect(computePlatformAccessMetrics([])).toEqual({
        totalCount: 0,
        ownerCount: 0,
        mfaEnrolledCount: 0,
        activeCount: 0,
        suspendedCount: 0,
      });
      expect(formatPlatformUserDate("")).toBe("—");

      const unicodeUser: PlatformUserDto = {
        ...SAMPLE_USERS[2],
        name: "আরিফুল ইসলাম (Long Enterprise Platform Operator Account Name)",
      };
      expect(filterPlatformUsers([unicodeUser], "আরিফুল", "")).toEqual([unicodeUser]);

      const updatedFromAnotherTab: PlatformSettingsDto = {
        ...SAMPLE_SETTINGS,
        auditLogRetentionDays: 730,
      };
      expect(
        getSettingInputValue(updatedFromAnotherTab, { idleTimeoutMinutes: "45" }, "auditLogRetentionDays")
      ).toBe("730");
      expect(
        getSettingInputValue(updatedFromAnotherTab, { idleTimeoutMinutes: "45" }, "idleTimeoutMinutes")
      ).toBe("45");

      const emptyAccessHtml = renderAccessView([]);
      expect(emptyAccessHtml).toContain("No platform administrators found");

      const emptySettingsHtml = renderSettingsView(null);
      expect(emptySettingsHtml).toContain("No platform settings found");
    });
  });

  describe("error cases", () => {
    it("maps 422 field errors to inputs and 409/generic errors to form alerts", () => {
      const err422 = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "platformRole", message: "Unknown role" }],
      });
      expect(parseApiFormErrors(err422, "Fallback")).toEqual({
        fieldErrors: { platformRole: "Unknown role" },
        formError: null,
      });

      const err409 = new ApiError({
        status: 409,
        code: "LAST_PLATFORM_ADMIN",
        message: "Cannot remove the last active Platform Owner",
        details: [{ field: "platformRole", message: "Last owner" }],
      });
      expect(parseApiFormErrors(err409, "Fallback")).toEqual({
        fieldErrors: {},
        formError: "Cannot remove the last active Platform Owner",
      });
    });

    it("flags invalid integers, out-of-range numbers, and empty text values in settings draft", () => {
      const result = buildSettingsPatchPayload(SAMPLE_SETTINGS, {
        failedLoginLockoutThreshold: "99",
        adminSessionLifetimeHours: "abc",
        passwordPolicy: "   ",
      });
      expect(result.changedKeys).toEqual([]);
      expect(result.fieldErrors.failedLoginLockoutThreshold).toBeDefined();
      expect(result.fieldErrors.adminSessionLifetimeHours).toBeDefined();
      expect(result.fieldErrors.passwordPolicy).toBe("Value cannot be empty.");
    });

    it("renders loading skeletons when query data has not resolved yet", () => {
      expect(() => renderAccessView()).not.toThrow();
      expect(() => renderSettingsView()).not.toThrow();
      expect(renderAccessView()).toContain("aria-busy=\"true\"");
      expect(renderSettingsView()).toContain("aria-busy=\"true\"");
    });
  });
});
