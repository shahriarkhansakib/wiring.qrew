import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  PlatformSettingsDtoSchema,
  PlatformSettingsReadResponseSchema,
} from "@/contracts";
import { getMockDb } from "../db";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

setupMockApi();

describe("Platform Settings MSW contract", () => {
  describe("happy paths", () => {
    it("reads default platform settings and updates partial unlocked fields", async () => {
      const initial = PlatformSettingsDtoSchema.parse(
        await api.superAdmin.platformSettings.get()
      );
      expect(initial.mfaRequirement).toBe("Mandatory");
      expect(initial.failedLoginLockoutThreshold).toBe(5);
      expect(initial.accountRecoveryWindow).toBe("TBD — pending policy decision");

      const auditBefore = getMockDb().getAuditLogs().length;
      const updated = PlatformSettingsDtoSchema.parse(
        await api.superAdmin.platformSettings.update({
          failedLoginLockoutThreshold: 8,
          idleTimeoutMinutes: 45,
          accountRecoveryWindow: "14 days",
          legalHoldSupport: "Enabled",
        })
      );
      expect(updated.failedLoginLockoutThreshold).toBe(8);
      expect(updated.idleTimeoutMinutes).toBe(45);
      expect(updated.accountRecoveryWindow).toBe("14 days");
      expect(updated.legalHoldSupport).toBe("Enabled");
      expect(updated.auditLogRetentionDays).toBe(365);
      expect(getMockDb().getAuditLogs().length).toBe(auditBefore + 1);
    });
  });

  describe("edge cases", () => {
    it("returns null on ?mock_empty=1 and persists changes across subsequent reads", async () => {
      setMockControls({ empty: true });
      const emptyRes = await rawRequest("/super-admin/platform-settings");
      expect(emptyRes.status).toBe(200);
      expect(PlatformSettingsReadResponseSchema.parse(emptyRes.body)).toBeNull();
      setMockControls(null);

      await api.superAdmin.platformSettings.update({
        failedLoginLockoutThreshold: 1,
        adminSessionLifetimeHours: 168,
        idleTimeoutMinutes: 1440,
        concurrentSessionLimit: 20,
        auditLogRetentionDays: 3650,
        tenantArchiveRetention: "৯০ দিন — সংরক্ষণ নীতি",
      });

      const reread = PlatformSettingsDtoSchema.parse(
        await api.superAdmin.platformSettings.get()
      );
      expect(reread.failedLoginLockoutThreshold).toBe(1);
      expect(reread.adminSessionLifetimeHours).toBe(168);
      expect(reread.auditLogRetentionDays).toBe(3650);
      expect(reread.tenantArchiveRetention).toBe("৯০ দিন — সংরক্ষণ নীতি");
    });
  });

  describe("error cases", () => {
    it("returns 400 VALIDATION_ERROR when PATCH body is malformed JSON", async () => {
      const badJson = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        rawBody: "{not-valid-json",
      });
      expect(badJson.status).toBe(400);
      expect(ApiErrorSchema.parse(badJson.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 409 PLATFORM_SETTING_LOCKED when trying to update a locked setting", async () => {
      const locked = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        body: { mfaRequirement: "Optional", tlsEnforcement: "Optional" },
      });
      expect(locked.status).toBe(409);
      const parsed = ApiErrorSchema.parse(locked.body);
      expect(parsed.error.code).toBe("PLATFORM_SETTING_LOCKED");
      expect(parsed.error.details?.map((d) => d.field)).toEqual([
        "mfaRequirement",
        "tlsEnforcement",
      ]);
    });

    it("returns 422 VALIDATION_ERROR for out-of-range bounds, empty strings, empty body, or unknown keys", async () => {
      const outOfRange = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        body: {
          failedLoginLockoutThreshold: 99,
          auditLogRetentionDays: 5,
        },
      });
      expect(outOfRange.status).toBe(422);
      expect(ApiErrorSchema.parse(outOfRange.body).error.code).toBe("VALIDATION_ERROR");

      const emptyString = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        body: { passwordPolicy: "   " },
      });
      expect(emptyString.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyString.body).error.code).toBe("VALIDATION_ERROR");

      const emptyObj = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        body: {},
      });
      expect(emptyObj.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyObj.body).error.code).toBe("VALIDATION_ERROR");

      const unknownKey = await rawRequest("/super-admin/platform-settings", {
        method: "PATCH",
        body: { unknownPolicyFlag: true },
      });
      expect(unknownKey.status).toBe(422);
      expect(ApiErrorSchema.parse(unknownKey.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 500 when ?mock_error=500 is injected", async () => {
      setMockControls({ errorStatus: 500 });
      const errRes = await rawRequest("/super-admin/platform-settings");
      expect(errRes.status).toBe(500);
      expect(ApiErrorSchema.parse(errRes.body).error.code).toBe("INTERNAL_ERROR");
    });
  });
});
