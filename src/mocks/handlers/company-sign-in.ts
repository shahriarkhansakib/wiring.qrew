import { HttpResponse } from "msw";
import { AUTH_ERROR_CODES, type TenantMemberTwoFactorRequest } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { MOCK_DEMO_AUTH_ACCOUNTS } from "../demo-credentials";
import { notifyMockDbChanged } from "../db";
import { errorResponse } from "../http";
import { buildAccessSnapshot } from "./access";
import {
  buildTenantPortalAccessContext,
  getAcceptedInvitesMap,
  getTwoFactorState,
} from "./auth-helpers";

/** What Qrew's company sign-in refuses once the password is right (ADR-0012 section 5). */

type CompanyTenant = NonNullable<ReturnType<DataStore["getTenantBySlug"]>>;

function findAccount(db: DataStore, email: string) {
  return db.data.users.find((user) => user.email.toLowerCase() === email);
}

function findMembership(db: DataStore, tenantId: string, userId: string | undefined) {
  return db.data.tenantMembers.find((m) => m.tenantId === tenantId && m.userId === userId);
}

export function companySignInRefusal(
  db: DataStore,
  tenant: CompanyTenant,
  email: string,
): Response | null {
  const account = findAccount(db, email);
  const membership = findMembership(db, tenant.id, account?.id);
  // An invited demo member has no store record; every other account needs a membership.
  if (!membership && getAcceptedInvitesMap(db).get(email)?.tenantId !== tenant.id) {
    return errorResponse(401, AUTH_ERROR_CODES.invalidCredentials, "Invalid email or password");
  }
  if (account?.platformRole === "Platform Owner" || account?.platformRole === "Platform Admin") {
    return errorResponse(
      403,
      "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED",
      "Platform administrators cannot access customer tenant workspaces",
    );
  }
  if (tenant.status.toLowerCase() === "suspended") {
    return errorResponse(403, "TENANT_SUSPENDED", "This workspace is currently suspended");
  }
  if (membership && membership.status.toLowerCase() !== "active") {
    return errorResponse(
      403,
      "MEMBERSHIP_INACTIVE",
      "Your membership in this workspace is suspended or revoked",
    );
  }
  return null;
}

/** The mock accepts any 6-digit code but `000000`, and each backup code once. */
export function companyTwoFactorFailure(
  db: DataStore,
  email: string,
  { code, method }: TenantMemberTwoFactorRequest,
): Response | null {
  const state = getTwoFactorState(db, email);
  if (state.lockedUntilMs && Date.now() < state.lockedUntilMs) {
    return errorResponse(
      429,
      AUTH_ERROR_CODES.accountTemporarilyLocked,
      "Account temporarily locked due to too many failed two-factor attempts.",
    );
  }
  const backupIndex = method === "backup_code" ? state.backupCodes.indexOf(code) : -1;
  const valid = method === "backup_code" ? backupIndex !== -1 : /^\d{6}$/.test(code) && code !== "000000";
  if (!valid) {
    state.challengeAttempts += 1;
    state.totalFailedAttempts += 1;
    if (state.totalFailedAttempts >= 10) state.lockedUntilMs = Date.now() + 15 * 60 * 1000;
    if (state.challengeAttempts >= 6) {
      return errorResponse(
        400,
        AUTH_ERROR_CODES.tooManyAttempts,
        "Too many failed attempts. Please request a new code.",
      );
    }
    return errorResponse(401, AUTH_ERROR_CODES.invalidCode, "Invalid code");
  }
  if (backupIndex !== -1) state.backupCodes.splice(backupIndex, 1);
  state.challengeAttempts = 0;
  state.totalFailedAttempts = 0;
  state.lockedUntilMs = null;
  return null;
}

/** Signs the demo user in and answers with the company session's context. */
export function completeCompanySignIn(
  db: DataStore,
  tenant: CompanyTenant,
  email: string,
): Response {
  const invited = getAcceptedInvitesMap(db).get(email);
  const demo = MOCK_DEMO_AUTH_ACCOUNTS.find((account) => account.email.toLowerCase() === email);
  const signedIn = db.signInDemoUser({
    email,
    fallbackName: invited?.name ?? demo?.name ?? "Staff Member",
    fallbackRole: "Tenant Member",
  });
  notifyMockDbChanged();
  return HttpResponse.json(companyAccessContext(db, tenant, signedIn));
}

/** A Tenant Owner opens the tenant side; everyone else opens their office. */
export function companyAccessContext(
  db: DataStore,
  tenant: CompanyTenant,
  user: { id: string; email: string; name: string },
) {
  const isOwner = findMembership(db, tenant.id, user.id)?.tenantRole === "Tenant Owner";
  const office = isOwner ? null : (db.data.offices.find((o) => o.tenantId === tenant.id) ?? null);
  const context = buildTenantPortalAccessContext({
    tenant,
    user,
    defaultOfficeId: office?.id ?? null,
    defaultRedirectPath: office
      ? routes.office(tenant.slug, office.slug, "overview")
      : routes.tenant(tenant.slug, "overview"),
    actorKind: "tenant_member",
  });
  if (!isOwner) return context;

  const permissions = buildAccessSnapshot(db)
    .grants.filter((grant) => grant.scope.type === "tenant" && grant.scope.tenantId === tenant.id)
    .flatMap((grant) => grant.permissions);
  return {
    ...context,
    tenant: { ...context.tenant, roleKey: "tenant_owner" },
    membership: {
      ...context.membership,
      userId: user.id,
      accountType: "universal" as const,
      roleKey: "tenant_owner",
      roleName: "Tenant Owner",
      permissions,
    },
  };
}
