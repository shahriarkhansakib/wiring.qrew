import { HttpResponse, http } from "msw";
import { z } from "zod";
import {
  TenantMemberForgotPasswordRequestSchema,
  TenantMemberResetPasswordRequestSchema,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import { getMockDb } from "../db";
import { errorResponse } from "../http";
import { getAcceptedInvitesMap, getCredentialsMap, readJsonBody } from "./auth";

/** Per-DataStore consumed password-reset tokens (test-isolated). */
const storeUsedResetTokens = new WeakMap<DataStore, Set<string>>();

export const MOCK_VALID_RESET_TOKEN = "valid-reset-token-1234";
export const MOCK_EXPIRED_RESET_TOKEN = "expired-reset-token-1234";
export const MOCK_USED_RESET_TOKEN = "used-reset-token-1234";
export const MOCK_RESET_OWNER_EMAIL = "rafiqul.islam@meridian.com";
export const MOCK_RESET_STAFF_EMAIL = "invited.staff@qrew.demo";

const BetterAuthForgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter an email address in the format name@company.com."),
  redirectTo: z.string().min(1).optional(),
});

const BetterAuthResetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required."),
  newPassword: z.string(),
});

function getUsedResetTokensSet(db: DataStore): Set<string> {
  let set = storeUsedResetTokens.get(db);
  if (!set) {
    set = new Set();
    storeUsedResetTokens.set(db, set);
  }
  return set;
}

/**
 * Auth password-recovery mock handlers:
 * - Better Auth universal: `/api/auth/request-password-reset`, `/api/auth/reset-password`
 * - Tenant member: `/api/v1/t/:tenantSlug/auth/forgot-password`, `/reset-password`
 */
export const authRecoveryHandlers = [
  http.post("*/api/auth/request-password-reset", async ({ request }) => {
    const bodyResult = await readJsonBody(request, BetterAuthForgotPasswordSchema);
    if ("response" in bodyResult) return bodyResult.response;
    return HttpResponse.json({ status: true });
  }),

  http.post("*/api/auth/reset-password", async ({ request }) => {
    const bodyResult = await readJsonBody(request, BetterAuthResetPasswordSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const { token, newPassword } = bodyResult.data;
    if (newPassword.length < 8) {
      return HttpResponse.json(
        { code: "PASSWORD_TOO_SHORT", message: "Password must be at least 8 characters." },
        { status: 400 },
      );
    }
    if (newPassword.length > 128) {
      return HttpResponse.json(
        { code: "PASSWORD_TOO_LONG", message: "Password must be at most 128 characters." },
        { status: 400 },
      );
    }

    const db = getMockDb();
    const usedTokens = getUsedResetTokensSet(db);
    if (token === MOCK_EXPIRED_RESET_TOKEN) {
      return HttpResponse.json(
        { code: "TOKEN_EXPIRED", message: "This password reset link has expired." },
        { status: 400 },
      );
    }
    if (token === MOCK_USED_RESET_TOKEN || usedTokens.has(token) || token !== MOCK_VALID_RESET_TOKEN) {
      return HttpResponse.json(
        {
          code: "INVALID_TOKEN",
          message: "This password reset link is invalid or has already been used.",
        },
        { status: 400 },
      );
    }

    usedTokens.add(token);
    getCredentialsMap(db).set(MOCK_RESET_OWNER_EMAIL.toLowerCase(), newPassword);
    return HttpResponse.json({ status: true });
  }),

  http.post("*/api/v1/t/:tenantSlug/auth/forgot-password", async ({ request }) => {
    const bodyResult = await readJsonBody(request, TenantMemberForgotPasswordRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    return HttpResponse.json({
      accepted: true as const,
      message:
        "If an eligible member account exists in this workspace, a password reset link has been sent.",
    });
  }),

  http.post("*/api/v1/t/:tenantSlug/auth/reset-password", async ({ params, request }) => {
    const tenantSlug = String(params.tenantSlug ?? "");
    const db = getMockDb();
    const tenant = db.getTenantBySlug(tenantSlug);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", `Tenant "${tenantSlug}" was not found.`);
    }

    const bodyResult = await readJsonBody(request, TenantMemberResetPasswordRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const { token, password } = bodyResult.data;
    const usedTokens = getUsedResetTokensSet(db);
    if (token === MOCK_EXPIRED_RESET_TOKEN) {
      return errorResponse(409, "RESET_TOKEN_EXPIRED", "This password reset link has expired.");
    }
    if (token === MOCK_USED_RESET_TOKEN || usedTokens.has(token)) {
      return errorResponse(
        409,
        "RESET_TOKEN_USED",
        "This password reset link has already been used.",
      );
    }
    if (token !== MOCK_VALID_RESET_TOKEN) {
      return errorResponse(404, "RESET_TOKEN_INVALID", "Password reset token is invalid.");
    }

    usedTokens.add(token);
    getCredentialsMap(db).set(MOCK_RESET_STAFF_EMAIL, password);
    const acceptedInvites = getAcceptedInvitesMap(db);
    if (!acceptedInvites.has(MOCK_RESET_STAFF_EMAIL)) {
      acceptedInvites.set(MOCK_RESET_STAFF_EMAIL, {
        name: "Staff Member",
        email: MOCK_RESET_STAFF_EMAIL,
        tenantId: tenant.id,
      });
    }
    return HttpResponse.json({ reset: true as const });
  }),
];
