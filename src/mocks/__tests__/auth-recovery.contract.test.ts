import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import { TenantPortalAccessContextDtoSchema } from "@/contracts";
import {
  MOCK_EXPIRED_RESET_TOKEN,
  MOCK_RESET_OWNER_EMAIL,
  MOCK_RESET_STAFF_EMAIL,
  MOCK_USED_RESET_TOKEN,
  MOCK_VALID_RESET_TOKEN,
} from "../handlers/auth-recovery";
import { setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Auth password recovery contracts (Better Auth & tenant member reset)", () => {
  describe("happy paths", () => {
    it("requests and completes universal password reset via Better Auth and signs in with the new password", async () => {
      await expect(
        api.auth.requestPasswordReset({
          email: MOCK_RESET_OWNER_EMAIL,
          redirectTo: "http://localhost:3000/reset-password",
        }),
      ).resolves.toBeUndefined();

      await expect(
        api.auth.resetPassword({
          token: MOCK_VALID_RESET_TOKEN,
          newPassword: "OwnerResetPassword#2026",
        }),
      ).resolves.toBeUndefined();

      const auth = await api.auth.signInEmail({
        email: MOCK_RESET_OWNER_EMAIL,
        password: "OwnerResetPassword#2026",
      });
      if ("twoFactorRedirect" in auth) {
        throw new Error("Expected direct sign-in without 2FA redirect.");
      }
      expect(auth.user.email).toBe(MOCK_RESET_OWNER_EMAIL);
    });

    it("requests and completes tenant staff password reset and signs in at /t/{slug}/auth/login", async () => {
      const forgot = await api.auth.tenantForgotPassword("sst", {
        email: MOCK_RESET_STAFF_EMAIL,
      });
      expect(forgot.accepted).toBe(true);
      expect(forgot.message).toBeTruthy();

      const reset = await api.auth.tenantResetPassword("sst", {
        token: MOCK_VALID_RESET_TOKEN,
        password: "StaffResetPassword#2026",
      });
      expect(reset.reset).toBe(true);

      const login = TenantPortalAccessContextDtoSchema.parse(
        await api.auth.tenantSignIn("sst", {
          email: MOCK_RESET_STAFF_EMAIL,
          password: "StaffResetPassword#2026",
        }),
      );
      expect(login.actorKind).toBe("tenant_member");
      expect(login.membership.email).toBe(MOCK_RESET_STAFF_EMAIL);
    });
  });

  describe("edge cases", () => {
    it("returns the same neutral response for unknown emails and unknown tenants on forgot-password", async () => {
      await expect(
        api.auth.requestPasswordReset({
          email: "nobody@unknown.example",
          redirectTo: "http://localhost:3000/reset-password",
        }),
      ).resolves.toBeUndefined();

      const res1 = await api.auth.tenantForgotPassword("sst", {
        email: "nobody@unknown.example",
      });
      const res2 = await api.auth.tenantForgotPassword("nonexistent-tenant", {
        email: "nobody@unknown.example",
      });
      expect(res1).toEqual(res2);
      expect(res1.accepted).toBe(true);
    });

    it("allows resetting another account's password while a different user is signed in", async () => {
      await api.auth.signInEmail({
        email: "sakib@qrew.io",
        password: "PlatformAdmin#2026",
      });
      expect(getStore().getCurrentUser().email).toBe("sakib@qrew.io");

      await expect(
        api.auth.resetPassword({
          token: MOCK_VALID_RESET_TOKEN,
          newPassword: "OwnerResetWhileSignedIn#2026",
        }),
      ).resolves.toBeUndefined();

      const ownerAuth = await api.auth.signInEmail({
        email: MOCK_RESET_OWNER_EMAIL,
        password: "OwnerResetWhileSignedIn#2026",
      });
      if ("twoFactorRedirect" in ownerAuth) {
        throw new Error("Expected direct sign-in without 2FA redirect.");
      }
      expect(ownerAuth.user.email).toBe(MOCK_RESET_OWNER_EMAIL);
    });
  });

  describe("error cases", () => {
    it("rejects expired, reused, and invalid reset tokens on universal and tenant reset-password", async () => {
      const universalExpired = await api.auth
        .resetPassword({ token: MOCK_EXPIRED_RESET_TOKEN, newPassword: "ValidPassword#2026" })
        .catch((e: unknown) => e);
      expect(universalExpired).toBeInstanceOf(ApiError);
      expect((universalExpired as ApiError).code).toBe("TOKEN_EXPIRED");

      const universalUsed = await api.auth
        .resetPassword({ token: MOCK_USED_RESET_TOKEN, newPassword: "ValidPassword#2026" })
        .catch((e: unknown) => e);
      expect(universalUsed).toBeInstanceOf(ApiError);
      expect((universalUsed as ApiError).code).toBe("INVALID_TOKEN");

      await api.auth.resetPassword({
        token: MOCK_VALID_RESET_TOKEN,
        newPassword: "ValidPassword#2026",
      });
      const universalReplay = await api.auth
        .resetPassword({ token: MOCK_VALID_RESET_TOKEN, newPassword: "AnotherPassword#2026" })
        .catch((e: unknown) => e);
      expect(universalReplay).toBeInstanceOf(ApiError);
      expect((universalReplay as ApiError).code).toBe("INVALID_TOKEN");

      const tenantExpired = await api.auth
        .tenantResetPassword("sst", {
          token: MOCK_EXPIRED_RESET_TOKEN,
          password: "ValidPassword#2026",
        })
        .catch((e: unknown) => e);
      expect(tenantExpired).toBeInstanceOf(ApiError);
      expect((tenantExpired as ApiError).status).toBe(409);
      expect((tenantExpired as ApiError).code).toBe("RESET_TOKEN_EXPIRED");

      const tenantInvalid = await api.auth
        .tenantResetPassword("sst", {
          token: "unknown-reset-token-1234",
          password: "ValidPassword#2026",
        })
        .catch((e: unknown) => e);
      expect(tenantInvalid).toBeInstanceOf(ApiError);
      expect((tenantInvalid as ApiError).status).toBe(404);
      expect((tenantInvalid as ApiError).code).toBe("RESET_TOKEN_INVALID");
    });

    it("surfaces password rule errors from Better Auth and Qrew 422 details[]", async () => {
      const universalShort = await api.auth
        .resetPassword({ token: MOCK_VALID_RESET_TOKEN, newPassword: "short" })
        .catch((e: unknown) => e);
      expect(universalShort).toBeInstanceOf(ApiError);
      expect((universalShort as ApiError).status).toBe(400);
      expect((universalShort as ApiError).code).toBe("PASSWORD_TOO_SHORT");

      const tenantShort = await api.auth
        .tenantResetPassword("sst", { token: MOCK_VALID_RESET_TOKEN, password: "short" })
        .catch((e: unknown) => e);
      expect(tenantShort).toBeInstanceOf(ApiError);
      expect((tenantShort as ApiError).status).toBe(422);
      expect((tenantShort as ApiError).details?.some((d) => d.field === "password")).toBe(true);
    });
  });
});
