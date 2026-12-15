import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { AUTH_ERROR_CODES } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { getDefaultPersonalThemeOverride } from "@/lib/theme-governance";
import {
  AVATAR_SWATCHES,
  buildAppearanceSyncPayload,
  buildProfileApiContext,
  extractProfileApiErrors,
  extractTotpSecret,
  formatTwoFactorEnrollmentError,
  isSwatchSelected,
  normalizeTwoFactorCode,
  parseSessionContextJson,
  resolveProfileTab,
  resolveProfileWorkspace,
  validatePasswordFields,
  validateProfileFields,
} from "../profile-helpers";

describe("profile-helpers", () => {
  describe("happy paths", () => {
    it("resolves profile tab, workspace, and API query context cleanly", () => {
      expect(resolveProfileTab("appearance")).toBe("appearance");
      expect(resolveProfileTab("security")).toBe("security");
      expect(resolveProfileTab("profile")).toBe("profile");

      expect(resolveProfileWorkspace("tenant", "platform")).toBe("tenant");
      expect(resolveProfileWorkspace(null, "office")).toBe("office");

      const ctx = buildProfileApiContext({
        workspace: "tenant",
        tenantIdParam: SEED_IDS.tenant.sst,
        sessionContext: { officeId: SEED_IDS.office.chittagong },
      });
      expect(ctx).toEqual({
        workspace: "tenant",
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
      });
    });

    it("normalizes 2FA codes and matches selected avatar swatches", () => {
      expect(normalizeTwoFactorCode(" 123 456 ")).toBe("123456");
      expect(isSwatchSelected("var(--accent-default)", AVATAR_SWATCHES[0])).toBe(true);
      expect(isSwatchSelected("var(--brand-blue)", AVATAR_SWATCHES[1])).toBe(true);
    });

    it("builds personal appearance sync payload from theme governance state", () => {
      const override = {
        ...getDefaultPersonalThemeOverride(),
        presetId: "qrew-tenant-purple",
      };
      const payload = buildAppearanceSyncPayload("dark", override);
      expect(payload).toEqual({
        globalMode: "dark",
        presetId: "qrew-tenant-purple",
        customPresets: [],
        customRules: [],
        useCustomRules: false,
      });
    });
  });

  describe("edge cases", () => {
    it("falls back safely for unknown tabs, workspaces, and malformed session context JSON", () => {
      expect(resolveProfileTab("unknown-tab")).toBe("profile");
      expect(resolveProfileTab(null)).toBe("profile");
      expect(resolveProfileWorkspace("not-a-workspace", "super-admin")).toBe("platform");
      expect(resolveProfileWorkspace(null, null)).toBe("platform");
      expect(parseSessionContextJson("{not-valid-json")).toEqual({});
      expect(parseSessionContextJson("null")).toEqual({});
    });

    it("accepts Bangla and Unicode names in profile validation", () => {
      expect(
        validateProfileFields({
          name: "নুসরাত জাহান",
          email: "nusrat@sst.com",
        }),
      ).toEqual({});
    });
  });

  describe("error cases", () => {
    it("validates missing or malformed profile and password inputs", () => {
      expect(validateProfileFields({ name: "  ", email: "bad-email" })).toEqual({
        name: "Full name is required.",
        email: "Enter an email address in the format name@company.com.",
      });

      expect(
        validatePasswordFields({
          currentPassword: "",
          newPassword: "short",
          confirmPassword: "other",
        }),
      ).toEqual({
        currentPassword: "Current password is required.",
        newPassword: "New password must be at least 8 characters long.",
        confirmPassword: "New password and confirmation do not match.",
      });

      expect(
        validatePasswordFields({
          currentPassword: "SamePassword#1",
          newPassword: "SamePassword#1",
          confirmPassword: "SamePassword#1",
        }),
      ).toEqual({
        newPassword: "New password must be different from your current password.",
      });
    });

    it("extracts per-field 422 details and form-level 409/500 ApiError messages", () => {
      const err422 = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details: [{ field: "email", message: "Invalid email" }],
      });
      expect(extractProfileApiErrors(err422, "Fallback")).toEqual({
        fieldErrors: { email: "Invalid email" },
        formError: null,
      });

      const err409 = new ApiError({
        status: 409,
        code: "EMAIL_ALREADY_REGISTERED",
        message: "Email already registered",
      });
      expect(extractProfileApiErrors(err409, "Fallback")).toEqual({
        fieldErrors: {},
        formError: "Email already registered",
      });
    });

    it("extracts TOTP secret from otpauth URI and maps Better Auth 2FA enrollment errors", () => {
      expect(
        extractTotpSecret("otpauth://totp/Qrew:admin@qrew.io?secret=JBSWY3DPEHPK3PXP&issuer=Qrew"),
      ).toBe("JBSWY3DPEHPK3PXP");
      expect(extractTotpSecret("otpauth://totp/Qrew:admin@qrew.io?issuer=Qrew")).toBeNull();
      expect(extractTotpSecret("not-a-uri")).toBeNull();

      expect(
        formatTwoFactorEnrollmentError(
          new ApiError({ status: 400, code: AUTH_ERROR_CODES.invalidPassword, message: "Bad" }),
          "Fallback",
        ),
      ).toBe("Current password is incorrect.");
      expect(
        formatTwoFactorEnrollmentError(
          new ApiError({
            status: 429,
            code: AUTH_ERROR_CODES.accountTemporarilyLocked,
            message: "Locked",
          }),
          "Fallback",
        ),
      ).toContain("15 minutes");
    });
  });
});
