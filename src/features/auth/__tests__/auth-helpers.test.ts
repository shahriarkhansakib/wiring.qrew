import type { TenantPortalAccessContextDto } from "@/contracts";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api";
import {
  AcceptInvitationResponseDtoSchema,
  AUTH_ERROR_CODES,
  InvitationPreviewDtoSchema,
  type DemoAuthPresetDto,
} from "@/contracts";
import {
  extractTenantSlugFromPathname,
  isPublicAuthPath,
  mapDefaultRedirectPath,
  parseDefaultRedirectPath,
  resolveSignInUrlForPath,
  sanitizeReturnPath,
} from "@/lib/auth-redirect";
import { defaultOfficeView } from "@/lib/http-route-availability";
import {
  extractAuthApiErrors,
  extractTwoFactorApiErrors,
  resolvePostSignInDestination,
  resolveTenantPostSignInDestination,
  resolveUniversalPostSignInDestination,
  toDemoSwitcherItems,
  validateEmailField,
  validatePasswordConfirmation,
  validateSignInField,
  validateTwoFactorCode,
  type RedirectSlugLookup,
} from "../auth-helpers";
import {
  getInvitationAcceptFormError,
  getInvitationPreviewErrorMessage,
  getInvitationStatusNotice,
  resolveAcceptedInvitationDestination,
  resolvePostInvitationAcceptDestination,
  validateInvitationAcceptField,
} from "../invitation-helpers";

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

const SAMPLE_TENANT_ID = "01960a10-0000-7000-8000-000000000001";
const SAMPLE_OFFICE_ID = "01960a20-0000-7000-8000-000000000002";

function createLookupStub(overrides: Partial<RedirectSlugLookup> = {}): RedirectSlugLookup {
  return {
    listTenants: vi.fn().mockResolvedValue([{ id: SAMPLE_TENANT_ID, slug: "sst" }]),
    getTenantBySlug: vi.fn().mockResolvedValue({ id: SAMPLE_TENANT_ID, slug: "sst" }),
    listMyOffices: vi.fn().mockResolvedValue([
      { id: SAMPLE_OFFICE_ID, slug: "chittagong-store", status: "active" },
    ]),
    getTenantAccess: vi.fn().mockResolvedValue(null),
    ...overrides,
  };
}

const officeMember = {
  entryScope: "office",
  membership: { permissions: [] },
} as unknown as TenantPortalAccessContextDto;
const owner = {
  entryScope: "tenant",
  membership: { permissions: ["tenant.read", "office.read"] },
} as unknown as TenantPortalAccessContextDto;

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

    it("resolves post-sign-in destinations and sign-in URLs with return path", async () => {
      const lookup = createLookupStub();
      const officeView = defaultOfficeView();

      await expect(
        resolvePostSignInDestination("/office/sst/chittagong-store/files", "/account/hub", undefined, lookup),
      ).resolves.toBe("/office/sst/chittagong-store/files");
      expect(lookup.listTenants).not.toHaveBeenCalled();

      // Qrew landing table rows
      await expect(
        resolvePostSignInDestination(null, "/admin", undefined, lookup),
      ).resolves.toBe("/platform/tenants");
      await expect(
        resolvePostSignInDestination(null, "/dashboard", undefined, lookup),
      ).resolves.toBe("/account/hub");
      await expect(
        resolvePostSignInDestination(
          null,
          `/dashboard/tenants/${SAMPLE_TENANT_ID}/offices/${SAMPLE_OFFICE_ID}`,
          undefined,
          lookup,
        ),
      ).resolves.toBe(`/office/sst/chittagong-store/${officeView}`);
      await expect(
        resolvePostSignInDestination(null, "/t/sst/dashboard", undefined, lookup),
      ).resolves.toBe("/tenant/sst/overview");
      await expect(
        resolvePostSignInDestination(null, `/t/sst/offices/${SAMPLE_OFFICE_ID}`, undefined, lookup),
      ).resolves.toBe(`/office/sst/chittagong-store/${officeView}`);

      // Invitation accept paths
      await expect(
        resolvePostInvitationAcceptDestination("/t/sst/login", "sst", lookup),
      ).resolves.toBe("/t/sst/sign-in");
      await expect(
        resolvePostInvitationAcceptDestination("/t/sst/sign-in", "sst", lookup),
      ).resolves.toBe("/t/sst/sign-in");
      await expect(
        resolvePostInvitationAcceptDestination(`/t/sst/offices/${SAMPLE_OFFICE_ID}`, "sst", lookup),
      ).resolves.toBe(`/office/sst/chittagong-store/${officeView}`);

      // Existing wiring routes & synchronous mapper
      await expect(
        resolvePostSignInDestination(null, "/account", undefined, lookup),
      ).resolves.toBe("/account/hub");
      expect(mapDefaultRedirectPath("/platform")).toBe("/platform/tenants");
      expect(mapDefaultRedirectPath("/platform/overview")).toBe("/platform/overview");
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
      expect(
        resolveSignInUrlForPath("/office/sst/chittagong-store/orders", {
          reason: "session_expired",
        }),
      ).toBe("/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders&reason=session_expired");
      expect(resolveSignInUrlForPath("/", { reason: "session_expired" })).toBe(
        "/sign-in?reason=session_expired",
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

    it("falls back to tenant overview or session home when office or tenant id is missing", async () => {
      const lookup = createLookupStub();
      const missingOfficeId = "01960a20-0000-7000-8000-000000009999";
      const missingTenantId = "01960a10-0000-7000-8000-000000009999";

      await expect(
        resolvePostSignInDestination(
          null,
          `/dashboard/tenants/${SAMPLE_TENANT_ID}/offices/${missingOfficeId}`,
          undefined,
          lookup,
        ),
      ).resolves.toBe("/tenant/sst/overview");

      await expect(
        resolvePostSignInDestination(
          null,
          `/t/sst/offices/${missingOfficeId}`,
          { tenantSlug: "sst" },
          lookup,
        ),
      ).resolves.toBe("/tenant/sst/overview");

      await expect(
        resolvePostSignInDestination(
          null,
          `/dashboard/tenants/${missingTenantId}/offices/${SAMPLE_OFFICE_ID}`,
          { sessionHome: "/platform/tenants" },
          lookup,
        ),
      ).resolves.toBe("/platform/tenants");

      expect(parseDefaultRedirectPath("/admin/")).toEqual({
        kind: "resolved",
        path: "/platform/tenants",
      });
      expect(parseDefaultRedirectPath("/t/sst/dashboard/")).toEqual({
        kind: "resolved",
        path: "/tenant/sst/overview",
      });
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

    it("sends an office member to their office, from the invitation, sign-in and ?next=", async () => {
      const home = `/office/sst/chittagong-store/${defaultOfficeView()}`;
      const lookup = createLookupStub({
        getTenantAccess: vi.fn().mockResolvedValue(officeMember),
      });
      const options = { tenantSlug: "sst" };

      await expect(
        resolvePostSignInDestination(null, `/t/sst/offices/${SAMPLE_OFFICE_ID}`, options, lookup),
      ).resolves.toBe(home);
      await expect(
        resolvePostInvitationAcceptDestination(`/t/sst/offices/${SAMPLE_OFFICE_ID}`, "sst", lookup),
      ).resolves.toBe(home);
      await expect(
        resolvePostSignInDestination(null, "/t/sst/dashboard", options, lookup),
      ).resolves.toBe(home);
      await expect(
        resolvePostSignInDestination("/tenant/sst/overview", null, options, lookup),
      ).resolves.toBe(home);
      expect(lookup.listMyOffices).toHaveBeenCalledWith(SAMPLE_TENANT_ID);
    });

    it("routes universal and tenant sign-in via resolveLanding", async () => {
      expect(
        resolveUniversalPostSignInDestination(null, {
          principalType: "admin",
          platformRoleKey: "platform_admin",
        }),
      ).toMatch(/^\/platform\//);

      expect(
        resolveUniversalPostSignInDestination(null, {
          principalType: "user",
          platformRoleKey: null,
        }),
      ).toBe("/account/hub");

      expect(
        resolveUniversalPostSignInDestination("/tenant/sst/overview", {
          principalType: "user",
          platformRoleKey: null,
        }),
      ).toBe("/tenant/sst/overview");

      const singleOfficeLookup = createLookupStub({
        listMyOffices: vi.fn().mockResolvedValue([
          { id: SAMPLE_OFFICE_ID, slug: "chittagong-store", status: "active", assignmentStatus: "active" },
        ]),
      });
      await expect(
        resolveTenantPostSignInDestination(
          null,
          "sst",
          { ...officeMember, tenant: { id: SAMPLE_TENANT_ID, name: "SST", slug: "sst", status: "active", createdAt: "", roleKey: "staff", membershipStatus: "active" } },
          singleOfficeLookup,
        ),
      ).resolves.toBe(`/office/sst/chittagong-store/${defaultOfficeView()}`);

      const multiOfficeLookup = createLookupStub({
        listMyOffices: vi.fn().mockResolvedValue([
          { id: SAMPLE_OFFICE_ID, slug: "chittagong-store", status: "active", assignmentStatus: "active" },
          { id: "01960a20-0000-7000-8000-000000000003", slug: "mongla-office", status: "active", assignmentStatus: "active" },
        ]),
      });
      await expect(
        resolveTenantPostSignInDestination(
          "/tenant/sst/overview",
          "sst",
          { ...officeMember, tenant: { id: SAMPLE_TENANT_ID, name: "SST", slug: "sst", status: "active", createdAt: "", roleKey: "staff", membershipStatus: "active" } },
          multiOfficeLookup,
        ),
      ).resolves.toBe("/t/sst/workspace");
    });

    it("sends a member with two active offices to the workspace chooser", async () => {
      const lookup = createLookupStub({
        getTenantAccess: vi.fn().mockResolvedValue(officeMember),
        listMyOffices: vi.fn().mockResolvedValue([
          { id: "a", slug: "closed", status: "archived" },
          { id: "b", slug: "main", status: "active" },
          { id: "c", slug: "annex", status: "active" },
        ]),
      });
      await expect(
        resolvePostSignInDestination(null, "/t/sst/dashboard", { tenantSlug: "sst" }, lookup),
      ).resolves.toBe("/t/sst/workspace");
    });

    it("keeps the owner on the tenant overview", async () => {
      const lookup = createLookupStub({ getTenantAccess: vi.fn().mockResolvedValue(owner) });
      await expect(
        resolvePostSignInDestination(null, "/t/sst/dashboard", { tenantSlug: "sst" }, lookup),
      ).resolves.toBe("/tenant/sst/overview");
      expect(lookup.listMyOffices).not.toHaveBeenCalled();
    });

    it("sends a member with no office, or a failing my-offices, to the workspace page", async () => {
      for (const listMyOffices of [
        vi.fn().mockResolvedValue([]),
        vi.fn().mockRejectedValue(new ApiError({ status: 500, code: "X", message: "down" })),
      ]) {
        const lookup = createLookupStub({
          getTenantAccess: vi.fn().mockResolvedValue(officeMember),
          listMyOffices,
        });
        await expect(
          resolvePostSignInDestination(
            null,
            `/t/sst/offices/${SAMPLE_OFFICE_ID}`,
            { tenantSlug: "sst" },
            lookup,
          ),
        ).resolves.toBe("/t/sst/workspace");
      }
    });

    it("falls back to safe session home on unknown paths, unsafe next, or API lookup errors", async () => {
      const failingLookup = createLookupStub({
        listTenants: vi.fn().mockRejectedValue(new Error("network error")),
        getTenantBySlug: vi.fn().mockRejectedValue(new Error("not found")),
        listMyOffices: vi.fn().mockRejectedValue(new Error("forbidden")),
      });

      expect(mapDefaultRedirectPath("/foo")).toBe("/account/hub");
      expect(mapDefaultRedirectPath("/foo", { sessionHome: "/platform/tenants" })).toBe(
        "/platform/tenants",
      );
      expect(mapDefaultRedirectPath("/foo", { tenantSlug: "sst" })).toBe("/tenant/sst/overview");

      await expect(
        resolvePostSignInDestination("//evil.com", "/admin", undefined, failingLookup),
      ).resolves.toBe("/platform/tenants");
      await expect(
        resolvePostSignInDestination("https://evil.example/phish", "/dashboard", undefined, failingLookup),
      ).resolves.toBe("/account/hub");
      await expect(
        resolvePostSignInDestination(
          null,
          `/dashboard/tenants/${SAMPLE_TENANT_ID}/offices/${SAMPLE_OFFICE_ID}`,
          undefined,
          failingLookup,
        ),
      ).resolves.toBe("/account/hub");
      await expect(
        resolvePostSignInDestination(
          null,
          `/t/sst/offices/${SAMPLE_OFFICE_ID}`,
          { tenantSlug: "sst" },
          failingLookup,
        ),
      ).resolves.toBe("/tenant/sst/overview");
      await expect(
        resolvePostInvitationAcceptDestination("//evil.com", "sst", failingLookup),
      ).resolves.toBe("/t/sst/sign-in");
      await expect(
        resolvePostInvitationAcceptDestination("/foo", "sst", failingLookup),
      ).resolves.toBe("/t/sst/sign-in");
    });
  });

  describe("invitation preview and status handling", () => {
    const basePreview = {
      tenantId: SAMPLE_TENANT_ID,
      tenantName: "SST Logistics",
      tenantSlug: "sst",
      email: "staff@qrew.demo",
      roleName: "Operations Specialist",
      officeName: "Chittagong Store",
      expiresAt: "2026-12-31T00:00:00.000Z",
    };

    it("happy paths: parses Qrew invitation preview for each status and accept response", () => {
      for (const status of ["pending", "accepted", "expired", "revoked"] as const) {
        const parsed = InvitationPreviewDtoSchema.parse({ ...basePreview, status });
        expect(parsed.status).toBe(status);
      }
      expect(getInvitationStatusNotice("pending")).toBeNull();

      const acceptedResponse = AcceptInvitationResponseDtoSchema.parse({
        invitationId: "0195a1b2-3c4d-7e8f-9a0b-000000000010",
        tenantId: SAMPLE_TENANT_ID,
        tenantName: "SST Logistics",
        tenantSlug: "sst",
        membershipId: "0195a1b2-3c4d-7e8f-9a0b-000000000011",
        roleKey: "staff",
        officeId: SAMPLE_OFFICE_ID,
        officeAssignmentId: "0195a1b2-3c4d-7e8f-9a0b-000000000012",
        accountType: "tenant_local",
        defaultRedirectPath: `/t/sst/offices/${SAMPLE_OFFICE_ID}`,
      });
      expect(acceptedResponse.defaultRedirectPath).toContain(SAMPLE_OFFICE_ID);
    });

    it("edge cases: accepts officeName: null and returns clear notices for non-pending statuses", () => {
      const parsed = InvitationPreviewDtoSchema.parse({
        ...basePreview,
        officeName: null,
        status: "expired",
      });
      expect(parsed.officeName).toBeNull();

      expect(getInvitationStatusNotice("accepted")?.variant).toBe("info");
      expect(getInvitationStatusNotice("expired")?.variant).toBe("warning");
      expect(getInvitationStatusNotice("revoked")?.variant).toBe("danger");
      expect(getInvitationStatusNotice("expired", "Chittagong Store")?.description).toContain(
        "Chittagong Store",
      );
      expect(getInvitationStatusNotice("revoked", "Chittagong Store")?.description).toContain(
        "send a new invitation",
      );
    });

    it("error cases: maps 404 to invalid-link message and rejects legacy valid-only shape", () => {
      const notFound = new ApiError({
        status: 404,
        code: "INVITATION_INVALID",
        message: "Not found",
      });
      expect(getInvitationPreviewErrorMessage(notFound)).toBe("This invitation link is not valid.");

      const legacyResult = InvitationPreviewDtoSchema.safeParse({
        valid: true,
        tenantSlug: "sst",
        tenantName: "SST Logistics",
        email: "staff@qrew.demo",
        roleName: "Staff",
        expiresAt: "2026-12-31T00:00:00.000Z",
      });
      expect(legacyResult.success).toBe(false);
    });
  });

  describe("after accepting an invitation", () => {
    const EMAIL = "staff@qrew.demo";
    const EXISTING = "/t/sst/sign-in?reason=existing_account";
    const toOffice = { defaultRedirectPath: `/t/sst/offices/${SAMPLE_OFFICE_ID}` };
    const sessionOf = (email: string) =>
      vi.fn().mockResolvedValue({ membership: { email } } as TenantPortalAccessContextDto);
    const failing = (status: number) =>
      vi.fn().mockRejectedValue(new ApiError({ status, code: "ERROR", message: "No" }));

    it("happy paths: a new account, signed in by Qrew, opens its office", async () => {
      await expect(
        resolveAcceptedInvitationDestination(
          toOffice,
          "sst",
          EMAIL,
          sessionOf("Staff@Qrew.demo"),
          createLookupStub(),
        ),
      ).resolves.toBe(`/office/sst/chittagong-store/${defaultOfficeView()}`);
    });

    it("edge cases: no session, or someone else's, means the account already existed", async () => {
      for (const session of [failing(401), sessionOf("colleague@qrew.demo")]) {
        await expect(
          resolveAcceptedInvitationDestination(toOffice, "sst", EMAIL, session, createLookupStub()),
        ).resolves.toBe(EXISTING);
      }
      const unread = sessionOf(EMAIL);
      await expect(
        resolveAcceptedInvitationDestination(
          { defaultRedirectPath: "/t/sst/sign-in" },
          "sst",
          EMAIL,
          unread,
          createLookupStub(),
        ),
      ).resolves.toBe("/t/sst/sign-in");
      expect(unread).not.toHaveBeenCalled();
    });

    it("error cases: a server error doesn't claim an existing account, and a wrong tick says what to do", async () => {
      await expect(
        resolveAcceptedInvitationDestination(
          toOffice,
          "sst",
          EMAIL,
          failing(503),
          createLookupStub(),
        ),
      ).resolves.not.toBe(EXISTING);

      const missing = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Name and password are required to create a new account",
      });
      expect(getInvitationAcceptFormError(missing, true)).toContain("Untick");
      expect(getInvitationAcceptFormError(missing, false)).toBe(missing.message);
      const expired = new ApiError({ status: 409, code: "INVITATION_EXPIRED", message: "Expired" });
      expect(getInvitationAcceptFormError(expired, true)).toBe("Expired");
      expect(getInvitationAcceptFormError(null, true)).toBeNull();
    });
  });

  describe("two-factor verification helpers", () => {
    it("happy paths: validates 6-digit TOTP (ignoring spaces) and backup recovery codes", () => {
      expect(validateTwoFactorCode("totp", "123 456")).toBeUndefined();
      expect(validateTwoFactorCode("backup", "ABCD-1234")).toBeUndefined();
    });

    it("edge cases: rejects malformed TOTP or blank backup codes", () => {
      expect(validateTwoFactorCode("totp", "12345")).toContain("6-digit");
      expect(validateTwoFactorCode("backup", "   ")).toContain("backup");
    });

    it("error cases: maps wrong code, exhausted challenge, and 15-min lockout clearly", () => {
      const wrongTotp = extractTwoFactorApiErrors(
        new ApiError({ status: 401, code: AUTH_ERROR_CODES.invalidTwoFactorCode, message: "Invalid" }),
        "totp",
      );
      expect(wrongTotp.fieldError).toContain("Invalid 6-digit");
      expect(wrongTotp.isLockedOut).toBe(false);

      const wrongBackup = extractTwoFactorApiErrors(
        new ApiError({ status: 400, code: AUTH_ERROR_CODES.invalidBackupCode, message: "Invalid" }),
        "backup",
      );
      expect(wrongBackup.fieldError).toContain("already-used backup code");

      const exhausted = extractTwoFactorApiErrors(
        new ApiError({ status: 400, code: AUTH_ERROR_CODES.tooManyAttempts, message: "Too many" }),
        "totp",
      );
      expect(exhausted.isChallengeExpired).toBe(true);
      expect(exhausted.formError).toContain("sign in again");

      const locked = extractTwoFactorApiErrors(
        new ApiError({
          status: 429,
          code: AUTH_ERROR_CODES.accountTemporarilyLocked,
          message: "Locked",
        }),
        "totp",
      );
      expect(locked.isLockedOut).toBe(true);
      expect(locked.formError).toContain("15 minutes");
    });
  });
});
