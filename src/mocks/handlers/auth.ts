import { HttpResponse, http } from "msw";
import {
  AUTH_ERROR_CODES,
  BetterAuthChangePasswordRequestSchema,
  BetterAuthUpdateUserRequestSchema,
  InvitationAcceptRequestSchema,
  ResendVerificationEmailRequestSchema,
  SignInRequestSchema,
  TenantLoginRequestSchema,
  type AccessContextDto,
  type AccessSnapshotDto,
  type BetterAuthChangePasswordResponse,
  type BetterAuthSignInResponse,
  type BetterAuthUpdateUserResponse,
  type DemoAuthPresetListResponse,
  type InvitationAcceptResponseDto,
  type InvitationPreviewDto,
  type TenantPortalAccessContextDto,
} from "@/contracts";
import { routes } from "@/lib/routes";
import { getMockDb, notifyMockDbChanged } from "../db";
import { MOCK_DEMO_AUTH_ACCOUNTS, toDemoAuthPresetDto } from "../demo-credentials";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import { buildAccessSnapshot } from "./access";
import {
  getAcceptedInvitesMap,
  getCredentialsMap,
  MOCK_EXPIRED_INVITATION_TOKEN,
  MOCK_VALID_INVITATION_TOKEN,
  readJsonBody,
  readMockMfaFlag,
  resolveDefaultRedirectPath,
  UNVERIFIED_DEMO_EMAIL,
} from "./auth-helpers";

const MOCK_PORTAL_ROLE_ID = "01900000-0000-7000-8000-000000000101";

function buildTenantPortalAccessContext(params: {
  tenant: { id: string; name: string; slug: string; status: string; createdAt?: string };
  user: { id: string; email: string; name: string };
  defaultOfficeId: string | null;
  defaultRedirectPath: string;
  actorKind: TenantPortalAccessContextDto["actorKind"];
}): TenantPortalAccessContextDto {
  const { tenant, user, defaultOfficeId, defaultRedirectPath, actorKind } = params;
  const isUniversal = actorKind === "universal_user";
  return {
    actorKind,
    canReturnToUniversalHub: isUniversal,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status.toLowerCase() === "suspended" ? "suspended" : "active",
      createdAt: tenant.createdAt || new Date().toISOString(),
      roleKey: "office_staff",
      membershipStatus: "active",
    },
    membership: {
      id: user.id,
      userId: isUniversal ? user.id : null,
      email: user.email,
      name: user.name,
      accountType: isUniversal ? "universal" : "tenant_local",
      roleId: MOCK_PORTAL_ROLE_ID,
      roleKey: "office_staff",
      roleName: "Office Staff",
      customRoles: [],
      permissions: [],
    },
    entryScope: defaultOfficeId ? "office" : "tenant",
    defaultOfficeId,
    defaultRedirectPath,
  };
}

export {
  getAcceptedInvitesMap,
  getCredentialsMap,
  MOCK_EXPIRED_INVITATION_TOKEN,
  MOCK_VALID_INVITATION_TOKEN,
  readJsonBody,
};

/**
 * Auth mock handlers:
 * - Mock-only demo presets: `GET /api/v1/auth/demo-presets`
 * - Better Auth universal endpoints: `/api/auth/sign-in/email`, `/sign-out`, `/send-verification-email`
 * - Access context: `GET /api/v1/access-context`
 * - Tenant member auth: `/api/v1/t/:tenantSlug/auth/login`, `/logout`, `/me/access`
 * - Staff invitations: `/api/v1/t/:tenantSlug/invitations/preview`, `/accept`
 */
export const authHandlers = [
  http.get("*/api/v1/auth/demo-presets", () => {
    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies DemoAuthPresetListResponse);
    }
    const body: DemoAuthPresetListResponse = MOCK_DEMO_AUTH_ACCOUNTS.map(toDemoAuthPresetDto);
    return HttpResponse.json(body);
  }),

  http.post("*/api/auth/sign-in/email", async ({ request }) => {
    const bodyResult = await readJsonBody(request, SignInRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const cleanEmail = bodyResult.data.email.trim().toLowerCase();
    const { password } = bodyResult.data;

    if (cleanEmail === UNVERIFIED_DEMO_EMAIL) {
      return HttpResponse.json(
        {
          code: AUTH_ERROR_CODES.emailNotVerified,
          message: "Please verify your email address before signing in.",
        },
        { status: 403 },
      );
    }

    const db = getMockDb();
    const credentials = getCredentialsMap(db);
    if (credentials.get(cleanEmail) !== password) {
      return HttpResponse.json(
        {
          code: AUTH_ERROR_CODES.invalidCredentials,
          message: "Invalid email or password",
        },
        { status: 401 },
      );
    }

    const matchedDemo = MOCK_DEMO_AUTH_ACCOUNTS.find(
      (account) => account.email.toLowerCase() === cleanEmail,
    );
    const signedIn = db.signInDemoUser({
      email: cleanEmail,
      fallbackName: matchedDemo?.name,
      fallbackRole: matchedDemo?.platformRole ?? "Platform User",
    });
    notifyMockDbChanged();

    const response: BetterAuthSignInResponse = {
      user: {
        id: signedIn.id,
        email: signedIn.email,
        name: signedIn.name,
        emailVerified: true,
      },
      redirect: false,
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/auth/sign-out", () => {
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/auth/send-verification-email", async ({ request }) => {
    const bodyResult = await readJsonBody(request, ResendVerificationEmailRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;
    return new HttpResponse(null, { status: 204 });
  }),

  http.post("*/api/auth/update-user", async ({ request }) => {
    const bodyResult = await readJsonBody(request, BetterAuthUpdateUserRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const db = getMockDb();
    const holder = db.getAccountHolderUser();
    holder.name = bodyResult.data.name;
    notifyMockDbChanged();

    const response: BetterAuthUpdateUserResponse = {
      status: true,
      user: {
        id: holder.id,
        email: holder.email,
        name: holder.name,
      },
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/auth/change-password", async ({ request }) => {
    const bodyResult = await readJsonBody(request, BetterAuthChangePasswordRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const db = getMockDb();
    const holder = db.getAccountHolderUser();
    const creds = getCredentialsMap(db);
    const expected = creds.get(holder.email.toLowerCase());
    if (expected && expected !== bodyResult.data.currentPassword) {
      return HttpResponse.json(
        { code: "INVALID_PASSWORD", message: "Current password is incorrect." },
        { status: 400 },
      );
    }

    creds.set(holder.email.toLowerCase(), bodyResult.data.newPassword);
    const response: BetterAuthChangePasswordResponse = {
      token: null,
      user: {
        id: holder.id,
        email: holder.email,
        name: holder.name,
      },
    };
    return HttpResponse.json(response);
  }),

  http.get("*/api/v1/access-context", () => {
    const db = getMockDb();
    const current = db.getCurrentUser();
    const response: AccessContextDto = {
      defaultRedirectPath: resolveDefaultRedirectPath(current.email, current.platformRole),
      user: {
        id: current.id,
        email: current.email,
        name: current.name,
        emailVerified: true,
        mfaEnabled: readMockMfaFlag(current.email),
      },
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/v1/t/:tenantSlug/auth/login", async ({ params, request }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    const tenant = db.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }

    const bodyResult = await readJsonBody(request, TenantLoginRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const cleanEmail = bodyResult.data.email.trim().toLowerCase();
    const { password } = bodyResult.data;

    if (cleanEmail === UNVERIFIED_DEMO_EMAIL) {
      return errorResponse(
        403,
        AUTH_ERROR_CODES.emailNotVerified,
        "Please verify your email address before signing in.",
      );
    }

    const credentials = getCredentialsMap(db);
    if (credentials.get(cleanEmail) !== password) {
      return errorResponse(401, AUTH_ERROR_CODES.invalidCredentials, "Invalid email or password");
    }

    const invited = getAcceptedInvitesMap(db).get(cleanEmail);
    const matchedDemo = MOCK_DEMO_AUTH_ACCOUNTS.find(
      (account) => account.email.toLowerCase() === cleanEmail,
    );
    const signedIn = db.signInDemoUser({
      email: cleanEmail,
      fallbackName: invited?.name ?? matchedDemo?.name ?? "Staff Member",
      fallbackRole: "Tenant Member",
    });
    notifyMockDbChanged();

    const offices = db.data.offices.filter((office) => office.tenantId === tenant.id);
    const defaultOffice = offices[0] ?? null;
    const defaultRedirectPath = defaultOffice
      ? routes.office(tenant.slug, defaultOffice.slug, "overview")
      : routes.tenant(tenant.slug, "overview");

    return HttpResponse.json(
      buildTenantPortalAccessContext({
        tenant,
        user: signedIn,
        defaultOfficeId: defaultOffice?.id ?? null,
        defaultRedirectPath,
        actorKind: "tenant_member",
      }),
    );
  }),

  http.post("*/api/v1/t/:tenantSlug/auth/logout", ({ params }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    if (!db.getTenantBySlug(tenantSlug)) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get("*/api/v1/t/:tenantSlug/me/access", ({ params }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    if (!db.getTenantBySlug(tenantSlug)) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }
    const snapshot: AccessSnapshotDto = buildAccessSnapshot(db);
    return HttpResponse.json(snapshot);
  }),

  http.get("*/api/v1/t/:tenantSlug/access-context", ({ params }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    const tenant = db.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }
    const current = db.getCurrentUser();
    const offices = db.data.offices.filter((office) => office.tenantId === tenant.id);
    const defaultOffice = offices[0] ?? null;
    const defaultRedirectPath = defaultOffice
      ? routes.office(tenant.slug, defaultOffice.slug, "overview")
      : routes.tenant(tenant.slug, "overview");
    return HttpResponse.json(
      buildTenantPortalAccessContext({
        tenant,
        user: current,
        defaultOfficeId: defaultOffice?.id ?? null,
        defaultRedirectPath,
        actorKind: "tenant_member",
      }),
    );
  }),

  http.get("*/api/v1/t/:tenantSlug/invitations/preview", ({ params, request }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    const tenant = db.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }

    const url = new URL(request.url);
    const token = url.searchParams.get("token")?.trim() ?? "";
    if (!token) {
      return errorResponse(422, "VALIDATION_ERROR", "Invitation token is required.");
    }
    if (token === MOCK_EXPIRED_INVITATION_TOKEN) {
      return errorResponse(410, AUTH_ERROR_CODES.invitationExpired, "This invitation has expired.");
    }
    if (token !== MOCK_VALID_INVITATION_TOKEN) {
      return errorResponse(
        404,
        AUTH_ERROR_CODES.invitationInvalid,
        "This invitation link is invalid or has already been used.",
      );
    }

    const offices = db.data.offices.filter((office) => office.tenantId === tenant.id);
    const preview: InvitationPreviewDto = {
      valid: true,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      email: "invited.staff@qrew.demo",
      roleName: "Operations Specialist",
      officeName: offices[0]?.name ?? null,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      invitedByName: "Tenant Admin",
    };
    return HttpResponse.json(preview);
  }),

  http.post("*/api/v1/t/:tenantSlug/invitations/accept", async ({ params, request }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    const tenant = db.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }

    const bodyResult = await readJsonBody(request, InvitationAcceptRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const { token, name, password } = bodyResult.data;
    if (token === MOCK_EXPIRED_INVITATION_TOKEN) {
      return errorResponse(410, AUTH_ERROR_CODES.invitationExpired, "This invitation has expired.");
    }
    if (token !== MOCK_VALID_INVITATION_TOKEN) {
      return errorResponse(
        404,
        AUTH_ERROR_CODES.invitationInvalid,
        "This invitation link is invalid or has already been used.",
      );
    }

    const email = "invited.staff@qrew.demo";
    getCredentialsMap(db).set(email, password);
    getAcceptedInvitesMap(db).set(email, { name, email });

    const response: InvitationAcceptResponseDto = {
      accepted: true,
      tenantSlug: tenant.slug,
      email,
      signInPath: `/t/${tenant.slug}/sign-in`,
    };
    return HttpResponse.json(response);
  }),
];
