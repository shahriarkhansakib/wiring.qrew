import type { z } from "zod";
import type { DataStore } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { MOCK_DEMO_AUTH_ACCOUNTS } from "../demo-credentials";
import { errorResponse, validationErrorResponse } from "../http";

/** Per-DataStore password registry for mock sign-in verification (test-isolated). */
const storeCredentials = new WeakMap<DataStore, Map<string, string>>();

/** Per-DataStore accepted invitation emails (test-isolated). */
const storeAcceptedInvites = new WeakMap<DataStore, Map<string, { name: string; email: string }>>();

export const UNVERIFIED_DEMO_EMAIL = "unverified@qrew.demo";
export const MOCK_VALID_INVITATION_TOKEN = "valid-invite-token";
export const MOCK_EXPIRED_INVITATION_TOKEN = "expired-invite-token";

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

export function getAcceptedInvitesMap(db: DataStore): Map<string, { name: string; email: string }> {
  let map = storeAcceptedInvites.get(db);
  if (!map) {
    map = new Map();
    storeAcceptedInvites.set(db, map);
  }
  return map;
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
