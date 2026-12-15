import { HttpResponse } from "msw";
import {
  AUTH_ERROR_CODES,
  BetterAuthTwoFactorDisableRequestSchema,
  BetterAuthTwoFactorEnableRequestSchema,
  BetterAuthTwoFactorVerifyBackupCodeRequestSchema,
  BetterAuthTwoFactorVerifyTotpRequestSchema,
  SignInRequestSchema,
  type BetterAuthSignInResponse,
  type BetterAuthTwoFactorDisableResponse,
  type BetterAuthTwoFactorEnableResponse,
  type BetterAuthTwoFactorVerifyResponse,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { MOCK_DEMO_AUTH_ACCOUNTS } from "../demo-credentials";
import {
  generateRuntimeBackupCodes,
  generateRuntimeBase32Secret,
  writeBrowser2FAFlag,
} from "../profile-state";
import {
  getCredentialsMap,
  getPendingChallengeEmail,
  getTwoFactorState,
  readJsonBody,
  setPendingChallengeEmail,
  UNVERIFIED_DEMO_EMAIL,
} from "./auth-helpers";

export async function handleBetterAuthSignInEmail(request: Request): Promise<Response> {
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

  const twoFactorState = getTwoFactorState(db, cleanEmail);
  if (twoFactorState.enabled) {
    twoFactorState.challengeAttempts = 0;
    setPendingChallengeEmail(db, cleanEmail);
    const challengeResponse: BetterAuthSignInResponse = { twoFactorRedirect: true };
    return HttpResponse.json(challengeResponse);
  }

  setPendingChallengeEmail(db, null);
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
}

export async function handleBetterAuthEnableTwoFactor(request: Request): Promise<Response> {
  const bodyResult = await readJsonBody(request, BetterAuthTwoFactorEnableRequestSchema);
  if ("response" in bodyResult) return bodyResult.response;

  const db = getMockDb();
  const current = db.getCurrentUser();
  const creds = getCredentialsMap(db);
  const expected = creds.get(current.email.toLowerCase());
  if (expected && expected !== bodyResult.data.password) {
    return HttpResponse.json(
      { code: AUTH_ERROR_CODES.invalidPassword, message: "Invalid password" },
      { status: 400 },
    );
  }

  const state = getTwoFactorState(db, current.email);
  const secret = generateRuntimeBase32Secret();
  const totpURI = `otpauth://totp/Qrew:${encodeURIComponent(current.email)}?secret=${secret}&issuer=Qrew`;
  const backupCodes = generateRuntimeBackupCodes();

  state.pendingSecret = secret;
  state.pendingTotpUri = totpURI;
  state.pendingBackupCodes = backupCodes;

  const response: BetterAuthTwoFactorEnableResponse = { totpURI, backupCodes };
  return HttpResponse.json(response);
}

export async function handleBetterAuthVerifyTotp(request: Request): Promise<Response> {
  const bodyResult = await readJsonBody(request, BetterAuthTwoFactorVerifyTotpRequestSchema);
  if ("response" in bodyResult) return bodyResult.response;

  const db = getMockDb();
  const challengeEmail = getPendingChallengeEmail(db);
  const targetEmail = (challengeEmail ?? db.getCurrentUser().email).toLowerCase();
  const state = getTwoFactorState(db, targetEmail);

  if (state.lockedUntilMs && Date.now() < state.lockedUntilMs) {
    return HttpResponse.json(
      {
        code: AUTH_ERROR_CODES.accountTemporarilyLocked,
        message: "Account temporarily locked due to too many failed two-factor attempts.",
      },
      { status: 429 },
    );
  }

  if (bodyResult.data.code === "000000") {
    state.challengeAttempts += 1;
    state.totalFailedAttempts += 1;
    if (state.totalFailedAttempts >= 10) {
      state.lockedUntilMs = Date.now() + 15 * 60 * 1000;
    }
    if (state.challengeAttempts >= 6) {
      return HttpResponse.json(
        {
          code: AUTH_ERROR_CODES.tooManyAttempts,
          message: "Too many failed attempts. Please request a new code.",
        },
        { status: 400 },
      );
    }
    return HttpResponse.json(
      { code: AUTH_ERROR_CODES.invalidTwoFactorCode, message: "Invalid two factor authentication" },
      { status: 401 },
    );
  }

  state.challengeAttempts = 0;
  state.totalFailedAttempts = 0;
  state.lockedUntilMs = null;

  if (!challengeEmail && state.pendingSecret) {
    state.enabled = true;
    state.secret = state.pendingSecret;
    state.backupCodes = [...state.pendingBackupCodes];
    state.pendingSecret = null;
    state.pendingTotpUri = null;
    state.pendingBackupCodes = [];
    writeBrowser2FAFlag(targetEmail, "", true);
    const response: BetterAuthTwoFactorVerifyResponse = { status: true };
    return HttpResponse.json(response);
  }

  setPendingChallengeEmail(db, null);
  const matchedDemo = MOCK_DEMO_AUTH_ACCOUNTS.find(
    (account) => account.email.toLowerCase() === targetEmail,
  );
  const signedIn = db.signInDemoUser({
    email: targetEmail,
    fallbackName: matchedDemo?.name,
    fallbackRole: matchedDemo?.platformRole ?? "Platform User",
  });
  notifyMockDbChanged();

  const response: BetterAuthTwoFactorVerifyResponse = {
    token: "mock-session-token",
    user: {
      id: signedIn.id,
      email: signedIn.email,
      name: signedIn.name,
      emailVerified: true,
    },
  };
  return HttpResponse.json(response);
}

export async function handleBetterAuthVerifyBackupCode(request: Request): Promise<Response> {
  const bodyResult = await readJsonBody(request, BetterAuthTwoFactorVerifyBackupCodeRequestSchema);
  if ("response" in bodyResult) return bodyResult.response;

  const db = getMockDb();
  const challengeEmail = getPendingChallengeEmail(db);
  const targetEmail = (challengeEmail ?? db.getCurrentUser().email).toLowerCase();
  const state = getTwoFactorState(db, targetEmail);

  if (state.lockedUntilMs && Date.now() < state.lockedUntilMs) {
    return HttpResponse.json(
      {
        code: AUTH_ERROR_CODES.accountTemporarilyLocked,
        message: "Account temporarily locked due to too many failed two-factor attempts.",
      },
      { status: 429 },
    );
  }

  const codeIdx = state.backupCodes.indexOf(bodyResult.data.code.trim());
  if (codeIdx === -1) {
    state.challengeAttempts += 1;
    state.totalFailedAttempts += 1;
    if (state.totalFailedAttempts >= 10) {
      state.lockedUntilMs = Date.now() + 15 * 60 * 1000;
    }
    return HttpResponse.json(
      { code: AUTH_ERROR_CODES.invalidBackupCode, message: "Invalid backup code" },
      { status: 400 },
    );
  }

  state.backupCodes.splice(codeIdx, 1);
  state.challengeAttempts = 0;
  state.totalFailedAttempts = 0;
  state.lockedUntilMs = null;
  setPendingChallengeEmail(db, null);

  const matchedDemo = MOCK_DEMO_AUTH_ACCOUNTS.find(
    (account) => account.email.toLowerCase() === targetEmail,
  );
  const signedIn = db.signInDemoUser({
    email: targetEmail,
    fallbackName: matchedDemo?.name,
    fallbackRole: matchedDemo?.platformRole ?? "Platform User",
  });
  notifyMockDbChanged();

  const response: BetterAuthTwoFactorVerifyResponse = {
    token: "mock-session-token",
    user: {
      id: signedIn.id,
      email: signedIn.email,
      name: signedIn.name,
      emailVerified: true,
    },
  };
  return HttpResponse.json(response);
}

export async function handleBetterAuthDisableTwoFactor(request: Request): Promise<Response> {
  const bodyResult = await readJsonBody(request, BetterAuthTwoFactorDisableRequestSchema);
  if ("response" in bodyResult) return bodyResult.response;

  const db = getMockDb();
  const current = db.getCurrentUser();
  const creds = getCredentialsMap(db);
  const expected = creds.get(current.email.toLowerCase());
  if (expected && expected !== bodyResult.data.password) {
    return HttpResponse.json(
      { code: AUTH_ERROR_CODES.invalidPassword, message: "Invalid password" },
      { status: 400 },
    );
  }

  const state = getTwoFactorState(db, current.email);
  state.enabled = false;
  state.secret = null;
  state.backupCodes = [];
  state.pendingSecret = null;
  state.pendingTotpUri = null;
  state.pendingBackupCodes = [];
  writeBrowser2FAFlag(current.email, "", false);

  const response: BetterAuthTwoFactorDisableResponse = { status: true };
  return HttpResponse.json(response);
}
