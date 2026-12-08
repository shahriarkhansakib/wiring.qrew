import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { DemoAuthPresetDto } from "@/contracts";
import {
  extractAuthApiErrors,
  toDemoSwitcherItems,
  validateSignInField,
  validateSignUpField,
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

describe("Auth helpers", () => {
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
        canRetry: false,
      });
    });

    it("validates valid Sign In and Sign Up fields", () => {
      expect(validateSignInField("email", "sakib@qrew.io")).toBeUndefined();
      expect(validateSignInField("password", "x")).toBeUndefined();
      expect(validateSignUpField("name", "Samira Khan")).toBeUndefined();
      expect(validateSignUpField("email", "samira@northstar.io")).toBeUndefined();
      expect(validateSignUpField("password", "Password123")).toBeUndefined();
    });

    it("maps demo presets into WorkspaceSwitcherItems safely", () => {
      const items = toDemoSwitcherItems(SAMPLE_PRESETS);
      expect(items[0].icon).toBe("qrewAccount");
      expect(items[1].icon).toBeUndefined();
    });
  });

  describe("edge cases", () => {
    it("accepts Bangla names and boundary 2/120 name and 8/128 password lengths", () => {
      expect(validateSignUpField("name", "সু")).toBeUndefined();
      expect(validateSignUpField("name", "স".repeat(120))).toBeUndefined();
      expect(validateSignUpField("password", "a".repeat(8))).toBeUndefined();
      expect(validateSignUpField("password", "a".repeat(128))).toBeUndefined();
      expect(toDemoSwitcherItems([])).toEqual([]);
    });

    it("drops unknown icon names when converting demo presets", () => {
      const items = toDemoSwitcherItems([{ ...SAMPLE_PRESETS[0], icon: "unknownIcon" }]);
      expect(items[0].icon).toBeUndefined();
    });
  });

  describe("error cases", () => {
    it("surfaces 401 invalid credentials without retry and 500/network with retry", () => {
      const err401 = new ApiError({
        status: 401,
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
      expect(extractAuthApiErrors(err401)).toEqual({
        fieldErrors: {},
        formError: "Invalid email or password",
        isForbidden: false,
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

    it("maps 409 duplicate email to both alert and email input, and handles 403/null", () => {
      const err409 = new ApiError({
        status: 409,
        code: "EMAIL_ALREADY_REGISTERED",
        message: "Already registered",
        details: [{ field: "email", message: "Email taken" }],
      });
      expect(extractAuthApiErrors(err409)).toEqual({
        fieldErrors: { email: "Email taken" },
        formError: "Already registered",
        isForbidden: false,
        canRetry: false,
      });

      const err403 = new ApiError({ status: 403, code: "FORBIDDEN", message: "Denied" });
      expect(extractAuthApiErrors(err403)).toMatchObject({
        formError: "Denied",
        isForbidden: true,
        canRetry: false,
      });

      expect(extractAuthApiErrors(null)).toEqual({
        fieldErrors: {},
        formError: null,
        isForbidden: false,
        canRetry: false,
      });
    });

    it("rejects invalid field inputs on blur checks", () => {
      expect(validateSignInField("email", "bad-email")).toBeTruthy();
      expect(validateSignInField("password", "")).toBeTruthy();
      expect(validateSignUpField("name", "A")).toBeTruthy();
      expect(validateSignUpField("password", "1234567")).toBeTruthy();
    });
  });
});
