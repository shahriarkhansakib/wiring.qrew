import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  ChangePasswordResponseSchema,
  PROFILE_ERROR_CODES,
  ProfileAppearanceDtoSchema,
  ProfileDtoSchema,
  TwoFactorBackupCodesResponseSchema,
  TwoFactorConfirmResponseSchema,
  TwoFactorDisableResponseSchema,
  TwoFactorEnrollResponseSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi, TEST_API_BASE_URL } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

describe("Profile, Appearance & Two-Factor MSW contract", () => {
  describe("happy paths", () => {
    it("reads, updates, and resets the user profile via GET/PATCH/DELETE /api/v1/profile", async () => {
      const { status, body } = await rawRequest("/profile?workspace=platform");
      expect(status).toBe(200);
      const initial = ProfileDtoSchema.parse(body);
      expect(initial.navigation.workspace).toBe("platform");
      expect(initial.hasCustomOverrides).toBe(false);

      const updated = ProfileDtoSchema.parse(
        await api.profile.update(
          {
            name: "Sakib Rahman",
            email: initial.email,
            phone: "+880 1700-000001",
            address: "Banani, Dhaka",
            bio: "Platform architect",
            avatarBg: "var(--brand-blue)",
            photo: null,
          },
          { workspace: "platform" },
        ),
      );
      expect(updated.name).toBe("Sakib Rahman");
      expect(updated.address).toBe("Banani, Dhaka");
      expect(updated.hasCustomOverrides).toBe(true);

      const restored = ProfileDtoSchema.parse(
        await api.profile.reset({ workspace: "platform" }),
      );
      expect(restored.hasCustomOverrides).toBe(false);
    });

    it("changes password via POST /api/v1/profile/password", async () => {
      const { status, body } = await rawRequest("/profile/password?workspace=platform", {
        method: "POST",
        body: {
          currentPassword: "InitialDemoValue",
          newPassword: "UpdatedValue2026!",
          confirmPassword: "UpdatedValue2026!",
        },
      });
      expect(status).toBe(200);
      const parsed = ChangePasswordResponseSchema.parse(body);
      expect(parsed.updated).toBe(true);
    });

    it("completes the 2FA enrol, confirm, backup-codes, and disable lifecycle", async () => {
      const enrollRes = await rawRequest("/profile/two-factor/enroll?workspace=platform", {
        method: "POST",
      });
      expect(enrollRes.status).toBe(200);
      const enrolled = TwoFactorEnrollResponseSchema.parse(enrollRes.body);
      expect(enrolled.manualKey.replace(/\s+/g, "")).toMatch(/^[A-Z2-7]{16}$/);
      expect(enrolled.otpauthUri).toContain("otpauth://totp/Qrew:");

      const confirmRes = await rawRequest("/profile/two-factor/confirm?workspace=platform", {
        method: "POST",
        body: { code: "123 456" },
      });
      expect(confirmRes.status).toBe(200);
      const confirmed = TwoFactorConfirmResponseSchema.parse(confirmRes.body);
      expect(confirmed.enabled).toBe(true);
      expect(confirmed.backupCodes).toHaveLength(8);

      const codesRes = await rawRequest("/profile/two-factor/backup-codes?workspace=platform");
      expect(codesRes.status).toBe(200);
      const fetchedCodes = TwoFactorBackupCodesResponseSchema.parse(codesRes.body);
      expect(fetchedCodes.backupCodes).toEqual(confirmed.backupCodes);

      const disableRes = await rawRequest("/profile/two-factor/disable?workspace=platform", {
        method: "POST",
      });
      expect(disableRes.status).toBe(200);
      const disabled = TwoFactorDisableResponseSchema.parse(disableRes.body);
      expect(disabled.enabled).toBe(false);
    });

    it("reads, updates, and resets personal appearance inside the tenant Theme Package bounds", async () => {
      const getRes = await rawRequest(
        `/profile/appearance?workspace=tenant&tenantId=${SEED_IDS.tenant.sst}`,
      );
      expect(getRes.status).toBe(200);
      const initial = ProfileAppearanceDtoSchema.parse(getRes.body);
      expect(initial.scopeId).toBe(SEED_IDS.tenant.sst);
      expect(initial.bundledPresetIds.length).toBeGreaterThan(0);

      const chosenPreset = initial.bundledPresetIds[0];
      const updated = ProfileAppearanceDtoSchema.parse(
        await api.profile.updateAppearance(
          {
            globalMode: "dark",
            presetId: chosenPreset,
          },
          { workspace: "tenant", tenantId: SEED_IDS.tenant.sst },
        ),
      );
      expect(updated.globalMode).toBe("dark");
      expect(updated.preference.presetId).toBe(chosenPreset);
      expect(updated.hasPersonalOverride).toBe(true);

      const reset = ProfileAppearanceDtoSchema.parse(
        await api.profile.resetAppearance({ workspace: "tenant", tenantId: SEED_IDS.tenant.sst }),
      );
      expect(reset.globalMode).toBeNull();
      expect(reset.preference.presetId).toBeNull();
      expect(reset.hasPersonalOverride).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("returns null on GET /profile and GET /profile/appearance when ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      expect(await api.profile.get({ workspace: "platform" })).toBeNull();
      expect(await api.profile.getAppearance({ workspace: "platform" })).toBeNull();
    });

    it("accepts Bangla and long names on PATCH /api/v1/profile and isolates per-user appearance", async () => {
      const longName = "নুসরাত জাহান ".repeat(6).trim();
      const updated = await api.profile.update(
        {
          name: longName,
          email: "nusrat@sst.com",
          bio: "বাংলা প্রোফাইল বিবরণ",
        },
        { workspace: "member", userId: SEED_IDS.user.nusrat },
      );
      expect(updated.name).toBe(longName);
      expect(updated.bio).toBe("বাংলা প্রোফাইল বিবরণ");

      const ctxUserA = {
        workspace: "member" as const,
        tenantId: SEED_IDS.tenant.sst,
        userId: SEED_IDS.user.nusrat,
      };
      const ctxUserB = {
        workspace: "member" as const,
        tenantId: SEED_IDS.tenant.sst,
        userId: SEED_IDS.user.fahim,
      };
      const appA = await api.profile.getAppearance(ctxUserA);
      expect(appA).not.toBeNull();
      await api.profile.updateAppearance(
        { globalMode: "dark", presetId: appA!.bundledPresetIds[0] },
        ctxUserA,
      );
      const appB = await api.profile.getAppearance(ctxUserB);
      expect(appB?.globalMode).toBeNull();
      expect(appB?.preference.presetId).toBeNull();
      expect(appB?.hasPersonalOverride).toBe(false);
    });

    it("honors ?mock_delay before responding", async () => {
      setMockControls({ delayMs: 120 });
      const start = Date.now();
      await api.profile.get({ workspace: "platform" });
      expect(Date.now() - start).toBeGreaterThanOrEqual(100);
    });
  });

  describe("error cases", () => {
    it("returns 400 VALIDATION_ERROR for invalid JSON and 422 for invalid profile fields", async () => {
      const badJson = await rawRequest("/profile?workspace=platform", {
        method: "PATCH",
        rawBody: "{invalid",
      });
      expect(badJson.status).toBe(400);
      expect(ApiErrorSchema.parse(badJson.body).error.code).toBe("VALIDATION_ERROR");

      const badFields = await rawRequest("/profile?workspace=platform", {
        method: "PATCH",
        body: { name: "", email: "not-an-email" },
      });
      expect(badFields.status).toBe(422);
      const err = ApiErrorSchema.parse(badFields.body);
      expect(err.error.code).toBe("VALIDATION_ERROR");
      expect(err.error.details?.map((d) => d.field)).toEqual(
        expect.arrayContaining(["name", "email"]),
      );
    });

    it("returns 409 EMAIL_ALREADY_REGISTERED when changing email to another user's email", async () => {
      const otherEmail = getStore().data.users.find((u) => u.id === SEED_IDS.user.mina)?.email;
      const res = await rawRequest("/profile?workspace=platform", {
        method: "PATCH",
        body: { name: "Sakib", email: otherEmail ?? "mina@qrew.io" },
      });
      expect(res.status).toBe(409);
      expect(ApiErrorSchema.parse(res.body).error.code).toBe(
        PROFILE_ERROR_CODES.emailAlreadyRegistered,
      );
    });

    it("returns 404 for unknown tenantId or userId in query context", async () => {
      const missingUser = await rawRequest(`/profile?workspace=member&userId=${UNKNOWN_UUID}`);
      expect(missingUser.status).toBe(404);
      expect(ApiErrorSchema.parse(missingUser.body).error.code).toBe(
        PROFILE_ERROR_CODES.profileNotFound,
      );

      const missingTenant = await rawRequest(
        `/profile/appearance?workspace=tenant&tenantId=${UNKNOWN_UUID}`,
      );
      expect(missingTenant.status).toBe(404);
      expect(ApiErrorSchema.parse(missingTenant.body).error.code).toBe("TENANT_NOT_FOUND");
    });

    it("enforces password validation and 2FA state/code error rules", async () => {
      await api.profile.changePassword(
        {
          currentPassword: "InitialValue",
          newPassword: "StrongPassword#1",
          confirmPassword: "StrongPassword#1",
        },
        { workspace: "platform" },
      );

      const wrongCurrent = await rawRequest("/profile/password?workspace=platform", {
        method: "POST",
        body: {
          currentPassword: "IncorrectPassword",
          newPassword: "AnotherPassword#2",
          confirmPassword: "AnotherPassword#2",
        },
      });
      expect(wrongCurrent.status).toBe(422);
      expect(ApiErrorSchema.parse(wrongCurrent.body).error.code).toBe(
        PROFILE_ERROR_CODES.invalidCurrentPassword,
      );

      const confirmBeforeEnroll = await rawRequest("/profile/two-factor/confirm?workspace=platform", {
        method: "POST",
        body: { code: "123456" },
      });
      expect(confirmBeforeEnroll.status).toBe(409);
      expect(ApiErrorSchema.parse(confirmBeforeEnroll.body).error.code).toBe(
        PROFILE_ERROR_CODES.twoFactorNotEnrolled,
      );

      await api.profile.enrollTwoFactor({ workspace: "platform" });
      const badCode = await rawRequest("/profile/two-factor/confirm?workspace=platform", {
        method: "POST",
        body: { code: "000000" },
      });
      expect(badCode.status).toBe(422);
      expect(ApiErrorSchema.parse(badCode.body).error.code).toBe(
        PROFILE_ERROR_CODES.invalidTwoFactorCode,
      );

      const disableOff = await rawRequest("/profile/two-factor/disable?workspace=platform", {
        method: "POST",
      });
      expect(disableOff.status).toBe(409);
      expect(ApiErrorSchema.parse(disableOff.body).error.code).toBe(
        PROFILE_ERROR_CODES.twoFactorNotEnabled,
      );
    });

    it("enforces tenant Theme Package bounds with 403 and 422 on PUT /api/v1/profile/appearance", async () => {
      const pkg = await api.superAdmin.themePackages.get(SEED_IDS.tenant.sst);
      const allowedPreset = pkg.includedBuiltInIds[0];

      await api.superAdmin.themePackages.update(SEED_IDS.tenant.sst, {
        includedBuiltInIds: [allowedPreset],
        packagePresets: [],
        defaultPresetId: allowedPreset,
        defaultMode: "light",
        useWorkspaceRules: false,
        workspaceRules: [],
        featureAccessMode: "custom",
        grantType: "permanent",
        grantExpiresAt: null,
        grantNote: "Lock mode switching",
        customFeatures: {
          allowModeSwitch: false,
          allowPresetSwitch: true,
          allowSeedBuilder: false,
          allowTokenOverrides: false,
          allowWorkspaceRules: false,
        },
      });

      const forbiddenMode = await rawRequest(
        `/profile/appearance?workspace=tenant&tenantId=${SEED_IDS.tenant.sst}`,
        {
          method: "PUT",
          body: { globalMode: "dark" },
        },
      );
      expect(forbiddenMode.status).toBe(403);
      expect(ApiErrorSchema.parse(forbiddenMode.body).error.code).toBe(
        PROFILE_ERROR_CODES.appearanceFeatureDisabled,
      );

      const unbundledPreset = await rawRequest(
        `/profile/appearance?workspace=tenant&tenantId=${SEED_IDS.tenant.sst}`,
        {
          method: "PUT",
          body: { presetId: "not-in-tenant-bundle" },
        },
      );
      expect(unbundledPreset.status).toBe(422);
      expect(ApiErrorSchema.parse(unbundledPreset.body).error.code).toBe("VALIDATION_ERROR");
    });

    it.each([401, 403, 500])("surfaces injected %i error envelope as ApiError", async (status) => {
      setMockControls({ errorStatus: status });
      const err = await api.profile.get({ workspace: "platform" }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(status);
    });

    it("rejects with INVALID_RESPONSE when response breaks contract", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/profile`, () => HttpResponse.json({ broken: true })),
      );
      const err = await api.profile.get({ workspace: "platform" }).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    });
  });
});
