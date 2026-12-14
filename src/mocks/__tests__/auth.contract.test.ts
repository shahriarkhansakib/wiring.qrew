import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  AcceptInvitationResponseDtoSchema,
  AccessContextDtoSchema,
  AccessSnapshotDtoSchema,
  AUTH_ERROR_CODES,
  DemoAuthPresetListResponseSchema,
  InvitationPreviewDtoSchema,
  TenantPortalAccessContextDtoSchema,
} from "@/contracts";
import {
  MOCK_ACCEPTED_INVITATION_TOKEN,
  MOCK_EXPIRED_INVITATION_TOKEN,
  MOCK_REVOKED_INVITATION_TOKEN,
  MOCK_VALID_INVITATION_TOKEN,
} from "../handlers/auth-helpers";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Auth contracts (Better Auth, access-context, tenant auth, invitations)", () => {
  describe("happy paths", () => {
    it("returns fictional demo presets from GET /api/v1/auth/demo-presets", async () => {
      const { status, body } = await rawRequest("/auth/demo-presets");
      expect(status).toBe(200);
      const presets = DemoAuthPresetListResponseSchema.parse(body);
      expect(presets).toHaveLength(6);
      expect(presets.map((p) => p.id)).toContain("qrew-account");
    });

    it("signs in universal owner via Better Auth and loads GET /api/v1/access-context", async () => {
      const presets = await api.auth.getDemoPresets();
      const accountDemo = presets.find((p) => p.id === "qrew-account")!;

      const auth = await api.auth.signInEmail({
        email: accountDemo.email,
        password: accountDemo.password,
      });
      expect(auth.user.email).toBe(accountDemo.email);
      expect(getStore().getCurrentUser().email).toBe(accountDemo.email);

      const context = AccessContextDtoSchema.parse(await api.auth.getAccessContext());
      expect(context.defaultRedirectPath).toBe("/account/hub");

      await expect(api.auth.signOut()).resolves.toBeUndefined();
    });

    it("previews and accepts a staff invitation, then signs in at /t/{slug}/auth/login", async () => {
      const preview = InvitationPreviewDtoSchema.parse(
        await api.auth.previewInvitation("sst", MOCK_VALID_INVITATION_TOKEN),
      );
      expect(preview.status).toBe("pending");
      expect(preview.tenantSlug).toBe("sst");

      const accepted = AcceptInvitationResponseDtoSchema.parse(
        await api.auth.acceptInvitation("sst", {
          token: MOCK_VALID_INVITATION_TOKEN,
          name: "Farhana Akter",
          password: "StaffPassword#2026",
        }),
      );
      expect(accepted.accountType).toBe("tenant_local");
      expect(accepted.defaultRedirectPath).toBe("/t/sst/sign-in");

      const login = TenantPortalAccessContextDtoSchema.parse(
        await api.auth.tenantSignIn("sst", {
          email: preview.email,
          password: "StaffPassword#2026",
        }),
      );
      expect(login.actorKind).toBe("tenant_member");
      expect(login.membership.name).toBe("Farhana Akter");
      expect(login.defaultRedirectPath).toContain("/office/sst/");

      const access = AccessSnapshotDtoSchema.parse(await api.auth.getTenantAccessSnapshot("sst"));
      expect(access.subject.email).toBe(preview.email);

      await expect(api.auth.tenantSignOut("sst")).resolves.toBeUndefined();
    });
  });

  describe("edge cases", () => {
    it("returns [] on GET /api/v1/auth/demo-presets when ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      expect(await api.auth.getDemoPresets()).toEqual([]);
    });

    it("normalizes trimmed and uppercase emails on Better Auth sign-in", async () => {
      const presets = await api.auth.getDemoPresets();
      const tenantDemo = presets.find((p) => p.id === "tenant")!;

      const auth = await api.auth.signInEmail({
        email: `  ${tenantDemo.email.toUpperCase()}  `,
        password: tenantDemo.password,
      });
      expect(auth.user.email).toBe(tenantDemo.email);
    });

    it("allows resending verification email for unverified accounts", async () => {
      await expect(
        api.auth.resendVerificationEmail({
          email: "unverified@qrew.demo",
          callbackURL: "/sign-in",
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe("error cases", () => {
    it("returns 401 INVALID_CREDENTIALS for wrong password on universal and tenant sign-in", async () => {
      const err1 = await api.auth
        .signInEmail({ email: "sakib@qrew.io", password: "WrongPassword" })
        .catch((e: unknown) => e);
      expect(err1).toBeInstanceOf(ApiError);
      expect((err1 as ApiError).status).toBe(401);
      expect((err1 as ApiError).code).toBe(AUTH_ERROR_CODES.invalidCredentials);

      const err2 = await api.auth
        .tenantSignIn("sst", { email: "sakib@qrew.io", password: "WrongPassword" })
        .catch((e: unknown) => e);
      expect(err2).toBeInstanceOf(ApiError);
      expect((err2 as ApiError).status).toBe(401);
      expect((err2 as ApiError).code).toBe(AUTH_ERROR_CODES.invalidCredentials);
    });

    it("returns 403 EMAIL_NOT_VERIFIED for unverified email", async () => {
      const err = await api.auth
        .signInEmail({ email: "unverified@qrew.demo", password: "AnyPassword#2026" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(403);
      expect((err as ApiError).code).toBe(AUTH_ERROR_CODES.emailNotVerified);
    });

    it("returns expired/accepted/revoked status on preview and 404 for unknown invitation", async () => {
      const expired = InvitationPreviewDtoSchema.parse(
        await api.auth.previewInvitation("sst", MOCK_EXPIRED_INVITATION_TOKEN),
      );
      expect(expired.status).toBe("expired");

      const accepted = InvitationPreviewDtoSchema.parse(
        await api.auth.previewInvitation("sst", MOCK_ACCEPTED_INVITATION_TOKEN),
      );
      expect(accepted.status).toBe("accepted");

      const revoked = InvitationPreviewDtoSchema.parse(
        await api.auth.previewInvitation("sst", MOCK_REVOKED_INVITATION_TOKEN),
      );
      expect(revoked.status).toBe("revoked");

      const invalid = await api.auth
        .previewInvitation("sst", "unknown-token")
        .catch((e: unknown) => e);
      expect(invalid).toBeInstanceOf(ApiError);
      expect((invalid as ApiError).status).toBe(404);
      expect((invalid as ApiError).code).toBe(AUTH_ERROR_CODES.invitationInvalid);
    });

    it("rejects with INVALID_RESPONSE when Better Auth response breaks contract", async () => {
      server.use(
        http.post("http://localhost/api/auth/sign-in/email", () =>
          HttpResponse.json({ user: { id: "" } }),
        ),
      );
      const err = await api.auth
        .signInEmail({ email: "sakib@qrew.io", password: "PlatformAdmin#2026" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    });

    it("updates user name via POST /api/auth/update-user and changes password via POST /api/auth/change-password", async () => {
      const updated = await api.auth.updateUser({ name: "Rafiqul Updated" });
      expect(updated.status).toBe(true);
      expect(updated.user?.name).toBe("Rafiqul Updated");

      const wrongPwdErr = await api.auth
        .changePassword({
          currentPassword: "WrongCurrentPassword",
          newPassword: "NewStrongPassword#2026",
        })
        .catch((e: unknown) => e);
      expect(wrongPwdErr).toBeInstanceOf(ApiError);
      expect((wrongPwdErr as ApiError).status).toBe(400);

      const changed = await api.auth.changePassword({
        currentPassword: "QrewAccount#2026",
        newPassword: "NewStrongPassword#2026",
      });
      expect(changed.user?.name).toBe("Rafiqul Updated");
    });

    it("loads GET /api/v1/t/:tenantSlug/access-context for a valid slug and returns 404 for unknown", async () => {
      const ctx = TenantPortalAccessContextDtoSchema.parse(
        await api.auth.getTenantAccessContext("sst"),
      );
      expect(ctx.actorKind).toBe("tenant_member");
      expect(ctx.tenant.slug).toBe("sst");
      expect(ctx.membership.email).toBeTruthy();

      const missing = await api.auth
        .getTenantAccessContext("no-such-tenant")
        .catch((e: unknown) => e);
      expect(missing).toBeInstanceOf(ApiError);
      expect((missing as ApiError).status).toBe(404);
    });
  });
});
