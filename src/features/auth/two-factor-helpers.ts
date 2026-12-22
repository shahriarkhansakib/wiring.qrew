import { isApiError } from "@/api";
import {
  AUTH_ERROR_CODES,
  BetterAuthTwoFactorVerifyBackupCodeRequestSchema,
  BetterAuthTwoFactorVerifyTotpRequestSchema,
} from "@/contracts";

export type TwoFactorVerifyMode = "totp" | "backup";

export interface ExtractedTwoFactorErrors {
  fieldError: string | undefined;
  formError: string | null;
  isLockedOut: boolean;
  isChallengeExpired: boolean;
  canRetry: boolean;
}

/** Maps Better Auth 2FA verification errors (wrong code, exhausted challenge, 15-min lockout) to inline UI state. */
export function extractTwoFactorApiErrors(
  error: unknown,
  mode: TwoFactorVerifyMode,
): ExtractedTwoFactorErrors {
  if (!error) {
    return {
      fieldError: undefined,
      formError: null,
      isLockedOut: false,
      isChallengeExpired: false,
      canRetry: false,
    };
  }
  if (isApiError(error)) {
    if (error.status === 429 || error.code === AUTH_ERROR_CODES.accountTemporarilyLocked) {
      return {
        fieldError: undefined,
        formError:
          "Too many failed attempts. Your account is temporarily locked for 15 minutes. Please wait before trying again.",
        isLockedOut: true,
        isChallengeExpired: false,
        canRetry: false,
      };
    }
    if (error.code === AUTH_ERROR_CODES.invalidTwoFactorCookie) {
      return {
        fieldError: undefined,
        formError: "This sign-in has expired. Go back and sign in again.",
        isLockedOut: false,
        isChallengeExpired: true,
        canRetry: false,
      };
    }
    if (error.code === AUTH_ERROR_CODES.tooManyAttempts) {
      return {
        fieldError: undefined,
        formError:
          "Too many invalid attempts for this sign-in challenge. Go back and sign in again to request a new check.",
        isLockedOut: false,
        isChallengeExpired: true,
        canRetry: false,
      };
    }
    if (
      mode === "backup" &&
      (error.code === AUTH_ERROR_CODES.invalidBackupCode || error.status === 400 || error.status === 401)
    ) {
      return {
        fieldError: "Invalid or already-used backup code. Each recovery code can only be used once.",
        formError: null,
        isLockedOut: false,
        isChallengeExpired: false,
        canRetry: false,
      };
    }
    if (
      error.code === AUTH_ERROR_CODES.invalidTwoFactorCode ||
      error.code === AUTH_ERROR_CODES.invalidCode ||
      error.status === 401
    ) {
      return {
        fieldError: "Invalid 6-digit verification code. Check your authenticator app and try again.",
        formError: null,
        isLockedOut: false,
        isChallengeExpired: false,
        canRetry: false,
      };
    }
    return {
      fieldError: undefined,
      formError: error.message || "Could not verify two-factor code.",
      isLockedOut: false,
      isChallengeExpired: false,
      canRetry: error.status === 0 || error.status >= 500,
    };
  }
  return {
    fieldError: undefined,
    formError: error instanceof Error ? error.message : "Could not verify two-factor code.",
    isLockedOut: false,
    isChallengeExpired: false,
    canRetry: true,
  };
}

/** Validates a 6-digit TOTP or backup recovery code against the Better Auth contract schemas. */
export function validateTwoFactorCode(mode: TwoFactorVerifyMode, raw: string): string | undefined {
  const schema =
    mode === "backup"
      ? BetterAuthTwoFactorVerifyBackupCodeRequestSchema.shape.code
      : BetterAuthTwoFactorVerifyTotpRequestSchema.shape.code;
  const result = schema.safeParse(raw);
  return result.success ? undefined : result.error.issues[0]?.message;
}
