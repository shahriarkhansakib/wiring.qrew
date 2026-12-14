import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { AUTH_ERROR_CODES, type DemoAuthPresetDto } from "@/contracts";
import {
  extractTenantSlugFromPathname,
  isPublicAuthPath,
  mapDefaultRedirectPath,
  resolveSignInUrlForPath,
  sanitizeReturnPath,
} from "@/lib/auth-redirect";
import {
  extractAuthApiErrors,
  resolvePostSignInDestination,
  toDemoSwitcherItems,
  validateEmailField,
  validateInvitationAcceptField,
  validatePasswordConfirmation,
  validateSignInField,
} from "../auth-helpers";

const SAMPLE_PRESETS: DemoAuthPresetDto[] = [
  {
    id: "qrew-account",
    label: "Qrew Account",
    title: "Qrew Account Hub",
    indicatorClass: "qrew-account",
    icon: "qrewAccount",
    email: "rafiqul.islam@meridian.com",
    password: "QrewAccount#2026",
    roleLabel: "Qrew Account Holder",
    redirectPath: "/account/hub",
  },
  {
    id: "platform",
    label: "Platform Admin",
    title: "Platform Admin",
    indicatorClass: "platform",
    email: "sakib@qrew.io",
    password: "PlatformAdmin#2026",
    roleLabel: "Platform Owner",
    redirectPath: "/platform/overview",
  },
];

describe("Auth helpers & redirect rules", () => {
  describe("happy paths", () => {
    it("maps 422 field details without displaying a duplicate form banner", () => {
      const err = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: [
          { field: "email", message: "Invalid email" },
          { field: "password", message: "Password must be at least 8 characters." },
        ],
      });
      expect(extractAuthApiErrors(err)).toEqual({
        fieldErrors: {
          email: "Invalid email",
          password: "Password must be at least 8 characters.",
        },
        formError: null,
        isForbidden: false,
        isUnverifiedEmail: false,
        isPlatformMfaRequired: false,
        isInvalidResetToken: false,
        canRetry: false,
      });
    });

    it("validates valid Sign In and Invitation Accept fields", () => {
      expect(validateSignInField("email", "sakib@qrew.io")).toBeUndefined();
      expect(validateSignInField("password", "x")).toBeUndefined();
      expect(validateInvitationAcceptField("name", "Samira Khan")).toBeUndefined();
      expect(validateInvitationAcceptField("password", "Password123")).toBeUndefined();
      expect(validateEmailField("owner@company.com")).toBeUndefined();
      expect(validatePasswordConfirmation("Secret#123", "Secret#123")).toBeUndefined();
    });

    it("maps demo presets into WorkspaceSwitcherItems safely", () => {
      const items = toDemoSwitcherItems(SAMPLE_PRESETS);
      expect(items[0].icon).toBe("qrewAccount");
      expect(items[1].icon).toBeUndefined();
    });

    it("resolves post-sign-in destinations and sign-in URLs with return path", () => {
      expect(resolvePostSignInDestination("/office/sst/chittagong-store/files", "/account/hub")).toBe(
        "/office/sst/chittagong-store/files",
      );
      expect(resolvePostSignInDestination(null, "/account")).toBe("/account/hub");
      expect(mapDefaultRedirectPath("/platform")).toBe("/platform/overview");
      expect(resolveSignInUrlForPath("/office/sst/chittagong-store/orders?tab=open")).toBe(
        "/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders%3Ftab%3Dopen",
      );
      expect(
        resolveSignInUrlForPath("/office/sst/chittagong-store/orders?tab=open", {
          tenantMemberSlug: "sst",
        }),
      ).toBe("/t/sst/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders%3Ftab%3Dopen");
      expect(resolveSignInUrlForPath("/t/sst/workspace")).toBe(
        "/t/sst/sign-in?next=%2Ft%2Fsst%2Fworkspace",
      );
      expect(extractTenantSlugFromPathname("/t/sst")).toBe("sst");
      expect(extractTenantSlugFromPathname("/tenant/sst/overview")).toBe("sst");
      expect(extractTenantSlugFromPathname("/tenant-super-admin/sst/overview")).toBe("sst");
      expect(extractTenantSlugFromPathname("/office/sst/chittagong-store/orders")).toBe("sst");
      expect(extractTenantSlugFromPathname("/office-admin/sst/chittagong-store/overview")).toBe("sst");
      expect(extractTenantSlugFromPathname("/office-config/sst/chittagong-store/roles")).toBe("sst");
      expect(extractTenantSlugFromPathname("/platform/tenants")).toBeNull();
      expect(extractTenantSlugFromPathname("/tenant-landing/sst")).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("accepts Bangla names and boundary 2/120 name and 8/128 password lengths", () => {
      expect(validateInvitationAcceptField("name", "সু")).toBeUndefined();
      expect(validateInvitationAcceptField("name", "স".repeat(120))).toBeUndefined();
      expect(validateInvitationAcceptField("password", "a".repeat(8))).toBeUndefined();
      expect(validateInvitationAcceptField("password", "a".repeat(128))).toBeUndefined();
      expect(toDemoSwitcherItems([])).toEqual([]);
    });

    it("drops unknown icon names when converting demo presets", () => {
      const items = toDemoSwitcherItems([{ ...SAMPLE_PRESETS[0], icon: "unknownIcon" }]);
      expect(items[0].icon).toBeUndefined();
    });

    it("rejects open redirects and auth loops in sanitizeReturnPath and isPublicAuthPath", () => {
      expect(sanitizeReturnPath("https://evil.example/phish")).toBeNull();
      expect(sanitizeReturnPath("//evil.example/phish")).toBeNull();
      expect(sanitizeReturnPath("/sign-in?next=/platform")).toBeNull();
      expect(sanitizeReturnPath("/forgot-password")).toBeNull();
      expect(sanitizeReturnPath("/reset-password?token=abc")).toBeNull();
      expect(sanitizeReturnPath("/t/sst/sign-in")).toBeNull();
      expect(sanitizeReturnPath("/t/sst/forgot-password")).toBeNull();
      expect(sanitizeReturnPath("/t/sst/reset-password?token=abc")).toBeNull();
      expect(isPublicAuthPath("/")).toBe(true);
      expect(isPublicAuthPath("/sign-in")).toBe(true);
      expect(isPublicAuthPath("/forgot-password")).toBe(true);
      expect(isPublicAuthPath("/reset-password")).toBe(true);
      expect(isPublicAuthPath("/t/sst/sign-in")).toBe(true);
      expect(isPublicAuthPath("/t/sst/forgot-password")).toBe(true);
      expect(isPublicAuthPath("/t/sst/reset-password")).toBe(true);
      expect(isPublicAuthPath("/t/sst/invitations/accept")).toBe(true);
      expect(isPublicAuthPath("/office/sst/chittagong-store/files")).toBe(false);
    });
  });

  describe("error cases", () => {
    it("surfaces 401 invalid credentials without retry and 500/network with retry", () => {
      const err401 = new ApiError({
        status: 401,
        code: AUTH_ERROR_CODES.invalidCredentials,
        message: "Invalid email or password",
      });
      expect(extractAuthApiErrors(err401)).toEqual({
        fieldErrors: {},
        formError: "Invalid email or password",
        isForbidden: false,
        isUnverifiedEmail: false,
        isPlatformMfaRequired: false,
        isInvalidResetToken: false,
        canRetry: false,
      });

      const err500 = new ApiError({
        status: 500,
        code: "INTERNAL_ERROR",
        message: "Server error",
      });
      expect(extractAuthApiErrors(err500).canRetry).toBe(true);

      const errNetwork = new ApiError({
        status: 0,
        code: "NETWORK_ERROR",
        message: "Network failure",
      });
      expect(extractAuthApiErrors(errNetwork).canRetry).toBe(true);
    });

    it("flags EMAIL_NOT_VERIFIED and PLATFORM_MFA_REQUIRED distinctly from generic 403", () => {
      const errUnverified = new ApiError({
        status: 403,
        code: AUTH_ERROR_CODES.emailNotVerified,
        message: "Please verify your email address before signing in.",
      });
      expect(extractAuthApiErrors(errUnverified)).toMatchObject({
        formError: "Please verify your email address before signing in.",
        isUnverifiedEmail: true,
        isForbidden: false,
        canRetry: false,
      });

      const errMfa = new ApiError({
        status: 403,
        code: AUTH_ERROR_CODES.platformMfaRequired,
        message: "MFA is required for platform administrators.",
      });
      expect(extractAuthApiErrors(errMfa)).toMatchObject({
        isPlatformMfaRequired: true,
        isForbidden: true,
      });

      expect(extractAuthApiErrors(null)).toEqual({
        fieldErrors: {},
        formError: null,
        isForbidden: false,
        isUnverifiedEmail: false,
        isPlatformMfaRequired: false,
        isInvalidResetToken: false,
        canRetry: false,
      });

      const errShort = new ApiError({
        status: 400,
        code: "PASSWORD_TOO_SHORT",
        message: "Password must be at least 8 characters.",
      });
      expect(extractAuthApiErrors(errShort).fieldErrors).toEqual({
        password: "Password must be at least 8 characters.",
        newPassword: "Password must be at least 8 characters.",
      });

      const errExpired = new ApiError({
        status: 409,
        code: "RESET_TOKEN_EXPIRED",
        message: "This password reset link has expired.",
      });
      expect(extractAuthApiErrors(errExpired).isInvalidResetToken).toBe(true);
    });

    it("rejects invalid field inputs on blur checks", () => {
      expect(validateSignInField("email", "bad-email")).toBeTruthy();
      expect(validateSignInField("password", "")).toBeTruthy();
      expect(validateInvitationAcceptField("name", "A")).toBeTruthy();
      expect(validateInvitationAcceptField("password", "1234567")).toBeTruthy();
      expect(validateEmailField("bad-email")).toBeTruthy();
      expect(validatePasswordConfirmation("Password#1", "")).toBeTruthy();
      expect(validatePasswordConfirmation("Password#1", "Password#2")).toBe("Passwords do not match.");
    });
  });
});
