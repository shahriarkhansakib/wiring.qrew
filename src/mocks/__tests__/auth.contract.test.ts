import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  AUTH_ERROR_CODES,
  AuthSessionResponseDtoSchema,
  DemoAuthPresetListResponseSchema,
  SessionResponseDtoSchema,
} from "@/contracts";
import { setMockControls } from "../inject";
import { server } from "../node";
import { rawRequest, setupMockApi, TEST_API_BASE_URL } from "./helpers";

const getStore = setupMockApi();

describe("Auth contracts (/api/v1/auth/*)", () => {
  describe("happy paths", () => {
    it("returns fictional demo presets from GET /api/v1/auth/demo-presets", async () => {
      const { status, body } = await rawRequest("/auth/demo-presets");
      expect(status).toBe(200);
      const presets = DemoAuthPresetListResponseSchema.parse(body);
      expect(presets).toHaveLength(6);
      expect(presets.map((p) => p.id)).toContain("qrew-account");
    });

    it("authenticates demo accounts via POST /api/v1/auth/sign-in and sets defaultRedirectPath", async () => {
      const presets = await api.auth.getDemoPresets();
      const accountDemo = presets.find((p) => p.id === "qrew-account")!;
      const platformDemo = presets.find((p) => p.id === "platform")!;
      const uiDemo = presets.find((p) => p.id === "ui-components")!;

      const res1 = await rawRequest("/auth/sign-in", {
        method: "POST",
        body: { email: accountDemo.email, password: accountDemo.password },
      });
      expect(res1.status).toBe(200);
      const session1 = AuthSessionResponseDtoSchema.parse(res1.body);
      expect(SessionResponseDtoSchema.safeParse(res1.body).success).toBe(true);
      expect(session1.defaultRedirectPath).toBe("/account/hub");
      expect(getStore().getCurrentUser().email).toBe(accountDemo.email);

      const session2 = await api.auth.signIn({
        email: platformDemo.email,
        password: platformDemo.password,
      });
      expect(session2.defaultRedirectPath).toBe("/platform/overview");

      const session3 = await api.auth.signIn({
        email: uiDemo.email,
        password: uiDemo.password,
      });
      expect(session3.defaultRedirectPath).toBe("/ui-components/design-system");
    });

    it("registers a new user via POST /api/v1/auth/sign-up and lets them sign in afterwards", async () => {
      const beforeAuditCount = getStore().getAuditLogs().length;

      const { status, body } = await rawRequest("/auth/sign-up", {
        method: "POST",
        body: {
          name: "Samira Khan",
          email: "samira@northstar.io",
          password: "StrongPassword#2026",
        },
      });
      expect(status).toBe(201);
      const created = AuthSessionResponseDtoSchema.parse(body);
      expect(SessionResponseDtoSchema.safeParse(body).success).toBe(true);
      expect(created.user.name).toBe("Samira Khan");
      expect(created.user.email).toBe("samira@northstar.io");
      expect(created.defaultRedirectPath).toBe("/account/hub");
      expect(getStore().getAuditLogs().length).toBe(beforeAuditCount + 1);

      const signedIn = await api.auth.signIn({
        email: "samira@northstar.io",
        password: "StrongPassword#2026",
      });
      expect(signedIn.user.id).toBe(created.user.id);
      expect(signedIn.defaultRedirectPath).toBe("/account/hub");
    });
  });

  describe("edge cases", () => {
    it("returns [] on GET /api/v1/auth/demo-presets when ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      expect(await api.auth.getDemoPresets()).toEqual([]);
    });

    it("normalizes trimmed and uppercase emails on sign-up and sign-in", async () => {
      const presets = await api.auth.getDemoPresets();
      const tenantDemo = presets.find((p) => p.id === "tenant")!;

      const signedIn = await api.auth.signIn({
        email: `  ${tenantDemo.email.toUpperCase()}  `,
        password: tenantDemo.password,
      });
      expect(signedIn.user.email).toBe(tenantDemo.email);

      const signedUp = await api.auth.signUp({
        name: "  Tariq Aziz  ",
        email: "  TARIQ.AZIZ@EXAMPLE.COM ",
        password: "ValidPass123",
      });
      expect(signedUp.user.name).toBe("Tariq Aziz");
      expect(signedUp.user.email).toBe("tariq.aziz@example.com");
    });

    it("accepts Bangla names and boundary name (2..120) and password (8..128) lengths on sign-up", async () => {
      const minRes = await api.auth.signUp({
        name: "সু",
        email: "min-bounds@example.com",
        password: "a".repeat(8),
      });
      expect(minRes.user.name).toBe("সু");

      const maxName = "স".repeat(120);
      const maxRes = await api.auth.signUp({
        name: maxName,
        email: "max-bounds@example.com",
        password: "b".repeat(128),
      });
      expect(maxRes.user.name).toBe(maxName);
    });

    it("honors ?mock_delay before answering", async () => {
      setMockControls({ delayMs: 120 });
      const start = Date.now();
      await api.auth.getDemoPresets();
      expect(Date.now() - start).toBeGreaterThanOrEqual(100);
    });
  });

  describe("error cases", () => {
    it("returns 400 VALIDATION_ERROR for non-JSON bodies on sign-in and sign-up", async () => {
      const r1 = await rawRequest("/auth/sign-in", { method: "POST", rawBody: "{bad" });
      expect(r1.status).toBe(400);
      expect(ApiErrorSchema.parse(r1.body).error.code).toBe("VALIDATION_ERROR");

      const r2 = await rawRequest("/auth/sign-up", { method: "POST", rawBody: "{bad" });
      expect(r2.status).toBe(400);
      expect(ApiErrorSchema.parse(r2.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 422 VALIDATION_ERROR with per-field details on invalid sign-in and sign-up inputs", async () => {
      const badSignIn = await rawRequest("/auth/sign-in", {
        method: "POST",
        body: { email: "not-an-email", password: "" },
      });
      expect(badSignIn.status).toBe(422);
      const err1 = ApiErrorSchema.parse(badSignIn.body);
      expect(err1.error.code).toBe("VALIDATION_ERROR");
      expect(err1.error.details?.map((d) => d.field)).toEqual(
        expect.arrayContaining(["email", "password"]),
      );

      const badSignUp = await rawRequest("/auth/sign-up", {
        method: "POST",
        body: { name: "A", email: "bad", password: "short" },
      });
      expect(badSignUp.status).toBe(422);
      const err2 = ApiErrorSchema.parse(badSignUp.body);
      expect(err2.error.code).toBe("VALIDATION_ERROR");
      expect(err2.error.details?.map((d) => d.field)).toEqual(
        expect.arrayContaining(["name", "email", "password"]),
      );
    });

    it("returns 401 INVALID_CREDENTIALS for wrong password or unknown email on sign-in", async () => {
      const wrongPw = await rawRequest("/auth/sign-in", {
        method: "POST",
        body: { email: "sakib@qrew.io", password: "WrongPassword" },
      });
      expect(wrongPw.status).toBe(401);
      expect(ApiErrorSchema.parse(wrongPw.body).error.code).toBe(
        AUTH_ERROR_CODES.invalidCredentials,
      );

      const unknownUser = await rawRequest("/auth/sign-in", {
        method: "POST",
        body: { email: "nobody@qrew.io", password: "SomePassword123" },
      });
      expect(unknownUser.status).toBe(401);
      expect(ApiErrorSchema.parse(unknownUser.body).error.code).toBe(
        AUTH_ERROR_CODES.invalidCredentials,
      );
    });

    it("returns 409 EMAIL_ALREADY_REGISTERED when signing up with an existing or demo email", async () => {
      const duplicateSeed = await rawRequest("/auth/sign-up", {
        method: "POST",
        body: {
          name: "Duplicate Sakib",
          email: "SAKIB@QREW.IO",
          password: "ValidPassword123",
        },
      });
      expect(duplicateSeed.status).toBe(409);
      const err1 = ApiErrorSchema.parse(duplicateSeed.body);
      expect(err1.error.code).toBe(AUTH_ERROR_CODES.emailAlreadyRegistered);
      expect(err1.error.details?.[0]?.field).toBe("email");

      const duplicateDemo = await rawRequest("/auth/sign-up", {
        method: "POST",
        body: {
          name: "Duplicate UI Demo",
          email: "ui.demo@qrew.io",
          password: "ValidPassword123",
        },
      });
      expect(duplicateDemo.status).toBe(409);
      expect(ApiErrorSchema.parse(duplicateDemo.body).error.code).toBe(
        AUTH_ERROR_CODES.emailAlreadyRegistered,
      );
    });

    it.each([403, 500])("surfaces injected %i as ApiError", async (status) => {
      setMockControls({ errorStatus: status });
      const err = await api.auth.getDemoPresets().catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(status);
    });

    it("rejects with INVALID_RESPONSE when response breaks contract", async () => {
      server.use(
        http.post(`${TEST_API_BASE_URL}/auth/sign-in`, () =>
          HttpResponse.json({ authenticated: true, user: { id: "bad" } }),
        ),
      );
      const err = await api.auth
        .signIn({ email: "sakib@qrew.io", password: "PlatformAdmin#2026" })
        .catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).code).toBe("INVALID_RESPONSE");
    });
  });
});
