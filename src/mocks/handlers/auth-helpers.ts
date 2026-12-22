import type { z } from "zod";
import type { TenantPortalAccessContextDto } from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { MOCK_DEMO_AUTH_ACCOUNTS } from "../demo-credentials";
import { errorResponse, validationErrorResponse } from "../http";

/** Per-DataStore password registry for mock sign-in verification (test-isolated). */
const storeCredentials = new WeakMap<DataStore, Map<string, string>>();

/** Per-DataStore accepted invitation emails (test-isolated). */
const storeAcceptedInvites = new WeakMap<DataStore, Map<string, { name: string; email: string; tenantId: string }>>();

export interface BetterAuthTwoFactorState {
  enabled: boolean;
  secret: string | null;
  backupCodes: string[];
  pendingSecret: string | null;
  pendingTotpUri: string | null;
  pendingBackupCodes: string[];
  challengeAttempts: number;
  totalFailedAttempts: number;
  lockedUntilMs: number | null;
}

const storeTwoFactorStates = new WeakMap<DataStore, Map<string, BetterAuthTwoFactorState>>();
const storePendingChallengeEmail = new WeakMap<DataStore, string | null>();

export const UNVERIFIED_DEMO_EMAIL = "unverified@qrew.demo";
export const MOCK_VALID_INVITATION_TOKEN = "valid-invite-token";
export const MOCK_EXPIRED_INVITATION_TOKEN = "expired-invite-token";
export const MOCK_ACCEPTED_INVITATION_TOKEN = "accepted-invite-token";
export const MOCK_REVOKED_INVITATION_TOKEN = "revoked-invite-token";

const MOCK_PORTAL_ROLE_ID = "01900000-0000-7000-8000-000000000101";

export function buildTenantPortalAccessContext(params: {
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

export function getCredentialsMap(db: DataStore): Map<string, string> {
  let map = storeCredentials.get(db);
  if (!map) {
    map = new Map(
      MOCK_DEMO_AUTH_ACCOUNTS.map((account) => [account.email.toLowerCase(), account.password]),
    );
    storeCredentials.set(db, map);
  }
  return map;
}

export function getAcceptedInvitesMap(
  db: DataStore,
): Map<string, { name: string; email: string; tenantId: string }> {
  let map = storeAcceptedInvites.get(db);
  if (!map) {
    map = new Map();
    storeAcceptedInvites.set(db, map);
  }
  return map;
}

export function getTwoFactorState(db: DataStore, email: string): BetterAuthTwoFactorState {
  let map = storeTwoFactorStates.get(db);
  if (!map) {
    map = new Map();
    storeTwoFactorStates.set(db, map);
  }
  const key = email.trim().toLowerCase();
  let state = map.get(key);
  if (!state) {
    state = {
      enabled: false,
      secret: null,
      backupCodes: [],
      pendingSecret: null,
      pendingTotpUri: null,
      pendingBackupCodes: [],
      challengeAttempts: 0,
      totalFailedAttempts: 0,
      lockedUntilMs: null,
    };
    map.set(key, state);
  }
  return state;
}

export function getPendingChallengeEmail(db: DataStore): string | null {
  return storePendingChallengeEmail.get(db) ?? null;
}

export function setPendingChallengeEmail(db: DataStore, email: string | null): void {
  storePendingChallengeEmail.set(db, email);
}

export function readMockMfaFlag(email: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem("qrew_2fa_qrew-account") === "true" ||
      window.localStorage.getItem(`qrew_2fa_${email}`) === "true"
    );
  } catch {
    return false;
  }
}

export async function readJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ data: z.infer<T> } | { response: Response }> {
  let json: unknown;
  try {
    const text = await request.text();
    json = text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return {
      response: errorResponse(400, "VALIDATION_ERROR", "The request body is not valid JSON"),
    };
  }
  const parsed = schema.safeParse(json ?? {});
  return parsed.success
    ? { data: parsed.data }
    : { response: validationErrorResponse(parsed.error, "Request validation failed") };
}

export function resolveDefaultRedirectPath(email: string, platformRole: string): string {
  const matchedDemo = MOCK_DEMO_AUTH_ACCOUNTS.find(
    (account) => account.email.toLowerCase() === email.toLowerCase(),
  );
  if (matchedDemo) return matchedDemo.redirectPath;
  return platformRole === "Platform Owner" ? routes.platform("overview") : routes.account("hub");
}
