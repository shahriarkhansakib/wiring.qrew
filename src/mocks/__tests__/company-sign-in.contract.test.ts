import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  PublicHostDtoSchema,
  TenantMemberLoginResponseDtoSchema,
  TenantPortalAccessContextDtoSchema,
} from "@/contracts";
import { resolveTenantPostSignInDestination } from "@/features/auth/auth-helpers";
import { getCredentialsMap, getTwoFactorState } from "../handlers/auth-helpers";
import { MOCK_CLIENT_HOSTNAME } from "../handlers/public-host";
import { setupMockApi } from "./helpers";

const getStore = setupMockApi();

const OWNER = { email: "rafiq@qrew.io", password: "TenantAdmin#2026" };
const MEMBER = { email: "jack@qrew.io", password: "OfficeLead#2026" };

async function signIn(body: { email: string; password: string }) {
  return TenantMemberLoginResponseDtoSchema.parse(await api.auth.tenantSignIn("sst", body));
}

describe("Company sign-in and client address contracts", () => {
  describe("happy paths", () => {
    it("signs a Tenant Owner in on the company page and lands on the tenant overview", async () => {
      const session = TenantPortalAccessContextDtoSchema.parse(await signIn(OWNER));

      expect(session.membership.accountType).toBe("universal");
      expect(session.entryScope).toBe("tenant");
      await expect(
        resolveTenantPostSignInDestination(null, "sst", session, {
          listMyOffices: async () => [],
        }),
      ).resolves.toBe("/tenant/sst/overview");
    });

    it("asks for the code before any session, then opens one", async () => {
      getTwoFactorState(getStore(), OWNER.email).enabled = true;

      await expect(signIn(OWNER)).resolves.toEqual({ twoFactorRequired: true });
      const session = await api.auth.tenantVerifyTwoFactor("sst", {
        code: "123456",
        method: "totp",
      });

      expect(session.membership.email).toBe(OWNER.email);
    });

    it("looks up the demo client address", async () => {
      const host = PublicHostDtoSchema.parse(await api.auth.lookupPublicHost(MOCK_CLIENT_HOSTNAME));

      expect(host.tenantSlug).toBe("sst");
      expect(host.brand.logoUrl).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("serves the brand of an active domain saved in the platform's branding tab", async () => {
      const host = PublicHostDtoSchema.parse(await api.auth.lookupPublicHost("app.sst.com"));

      expect(host.brand.displayName).toBe("SST Logistics");
    });

    it("accepts a backup code once", async () => {
      const state = getTwoFactorState(getStore(), OWNER.email);
      state.enabled = true;
      state.backupCodes = ["ABCDE-12345"];
      const body = { code: "ABCDE-12345", method: "backup_code" } as const;

      await signIn(OWNER);
      await expect(api.auth.tenantVerifyTwoFactor("sst", body)).resolves.toBeDefined();
      await signIn(OWNER);
      await expect(api.auth.tenantVerifyTwoFactor("sst", body)).rejects.toMatchObject({
        status: 401,
      });
    });
  });

  describe("error cases", () => {
    it("answers a wrong password and an unknown email alike", async () => {
      const generic = { status: 401, code: "INVALID_CREDENTIALS", message: "Invalid email or password" };

      await expect(signIn({ ...OWNER, password: "nope" })).rejects.toMatchObject(generic);
      await expect(signIn({ email: "nobody@qrew.io", password: "nope" })).rejects.toMatchObject(generic);
    });

    it("refuses a wrong code, and a code with no sign-in behind it", async () => {
      await expect(
        api.auth.tenantVerifyTwoFactor("sst", { code: "123456", method: "totp" }),
      ).rejects.toMatchObject({ status: 401, code: "INVALID_TWO_FACTOR_COOKIE" });

      getTwoFactorState(getStore(), OWNER.email).enabled = true;
      await signIn(OWNER);
      await expect(
        api.auth.tenantVerifyTwoFactor("sst", { code: "000000", method: "totp" }),
      ).rejects.toMatchObject({ status: 401, code: "INVALID_CODE" });
    });

    it("refuses a suspended member and a suspended tenant", async () => {
      const db = getStore();
      const jack = db.data.users.find((user) => user.email === MEMBER.email)!;
      const sst = db.data.tenants.find((tenant) => tenant.slug === "sst")!;
      db.data.tenantMembers.find((m) => m.tenantId === sst.id && m.userId === jack.id)!.status =
        "Suspended";
      await expect(signIn(MEMBER)).rejects.toMatchObject({
        status: 403,
        code: "MEMBERSHIP_INACTIVE",
      });

      sst.status = "Suspended";
      await expect(signIn(OWNER)).rejects.toMatchObject({ status: 403, code: "TENANT_SUSPENDED" });
    });

    it("refuses a platform administrator", async () => {
      const admin = { email: "sakib@qrew.io", password: "PlatformAdmin#2026" };
      getCredentialsMap(getStore()).set(admin.email, admin.password);
      getStore().data.tenantMembers.push({
        ...getStore().data.tenantMembers[0],
        id: "admin-membership",
        userId: getStore().data.users.find((user) => user.email === admin.email)!.id,
      });

      await expect(signIn(admin)).rejects.toMatchObject({
        status: 403,
        code: "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED",
      });
    });

    it("answers an address it does not know as not found", async () => {
      await expect(api.auth.lookupPublicHost("app.unknown.localhost")).rejects.toMatchObject({
        status: 404,
      });
    });
  });
});
