import { HttpResponse, http } from "msw";
import type { z } from "zod";
import {
  AUTH_ERROR_CODES,
  SignInRequestSchema,
  SignUpRequestSchema,
  type AuthSessionResponseDto,
  type DemoAuthPresetListResponse,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { routes } from "@/lib/routes";
import { getMockDb, notifyMockDbChanged } from "../db";
import { MOCK_DEMO_AUTH_ACCOUNTS, toDemoAuthPresetDto } from "../demo-credentials";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";

/** Per-DataStore password registry for mock sign-in/sign-up verification (test-isolated). */
const storeCredentials = new WeakMap<DataStore, Map<string, string>>();

function getCredentialsMap(db: DataStore): Map<string, string> {
  let map = storeCredentials.get(db);
  if (!map) {
    map = new Map(
      MOCK_DEMO_AUTH_ACCOUNTS.map((account) => [account.email.toLowerCase(), account.password]),
    );
    storeCredentials.set(db, map);
  }
  return map;
}

function readMockMfaFlag(email: string): boolean {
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

async function readJsonBody<T extends z.ZodType>(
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

/**
 * Auth mock handlers (`/api/v1/auth/demo-presets`, `/sign-in`, `/sign-up`).
 * Fictional demo credentials live strictly in `src/mocks/demo-credentials.ts`.
 */
export const authHandlers = [
  http.get("*/api/v1/auth/demo-presets", () => {
    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies DemoAuthPresetListResponse);
    }
    const body: DemoAuthPresetListResponse = MOCK_DEMO_AUTH_ACCOUNTS.map(toDemoAuthPresetDto);
    return HttpResponse.json(body);
  }),

  http.post("*/api/v1/auth/sign-in", async ({ request }) => {
    const bodyResult = await readJsonBody(request, SignInRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const cleanEmail = bodyResult.data.email.trim().toLowerCase();
    const { password } = bodyResult.data;

    const db = getMockDb();
    const credentials = getCredentialsMap(db);
    if (credentials.get(cleanEmail) !== password) {
      return errorResponse(401, AUTH_ERROR_CODES.invalidCredentials, "Invalid email or password");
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

    const defaultRedirectPath = matchedDemo
      ? matchedDemo.redirectPath
      : signedIn.platformRole === "Platform Owner"
        ? routes.platform("overview")
        : routes.account("hub");

    const response: AuthSessionResponseDto = {
      authenticated: true,
      user: {
        id: signedIn.id,
        email: signedIn.email,
        name: signedIn.name,
        emailVerified: true,
        mfaEnabled: readMockMfaFlag(signedIn.email),
      },
      defaultRedirectPath,
    };
    return HttpResponse.json(response);
  }),

  http.post("*/api/v1/auth/sign-up", async ({ request }) => {
    const bodyResult = await readJsonBody(request, SignUpRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const cleanName = bodyResult.data.name.trim();
    const cleanEmail = bodyResult.data.email.trim().toLowerCase();
    const { password } = bodyResult.data;

    const db = getMockDb();
    const credentials = getCredentialsMap(db);
    const existsInStore = db.data.users.some((user) => user.email.toLowerCase() === cleanEmail);
    if (existsInStore || credentials.has(cleanEmail)) {
      return errorResponse(
        409,
        AUTH_ERROR_CODES.emailAlreadyRegistered,
        "An account with this email already exists. Please sign in instead.",
        [
          {
            field: "email",
            code: AUTH_ERROR_CODES.emailAlreadyRegistered,
            message: "An account with this email already exists. Please sign in instead.",
          },
        ],
      );
    }

    const created = db.registerDemoUser({ name: cleanName, email: cleanEmail });
    credentials.set(cleanEmail, password);
    notifyMockDbChanged();

    const response: AuthSessionResponseDto = {
      authenticated: true,
      user: {
        id: created.id,
        email: created.email,
        name: created.name,
        emailVerified: true,
        mfaEnabled: false,
      },
      defaultRedirectPath: routes.account("hub"),
    };
    return HttpResponse.json(response, { status: 201 });
  }),
];
