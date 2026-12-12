import { isApiError } from "@/api";
import type { WorkspaceSwitcherItem } from "@/components/shell/WorkspaceSwitcherPills";
import {
  AUTH_ERROR_CODES,
  InvitationAcceptRequestSchema,
  SignInRequestSchema,
  TenantMemberForgotPasswordRequestSchema,
  type DemoAuthPresetDto,
} from "@/contracts";
import { mapDefaultRedirectPath, sanitizeReturnPath } from "@/lib/auth-redirect";

const INVALID_RESET_TOKEN_CODES = new Set([
  "INVALID_TOKEN",
  "TOKEN_EXPIRED",
  "RESET_TOKEN_INVALID",
  "RESET_TOKEN_USED",
  "RESET_TOKEN_EXPIRED",
]);

const PASSWORD_FIELD_ERROR_CODES = new Set(["PASSWORD_TOO_SHORT", "PASSWORD_TOO_LONG"]);

export interface ExtractedAuthApiErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
  isForbidden: boolean;
  isUnverifiedEmail: boolean;
  isPlatformMfaRequired: boolean;
  isInvalidResetToken: boolean;
  canRetry: boolean;
}

/** Maps `ApiError` failures into inline field errors (`422` / `409`) and alert state. */
export function extractAuthApiErrors(error: unknown): ExtractedAuthApiErrors {
  if (!error) {
    return {
      fieldErrors: {},
      formError: null,
      isForbidden: false,
      isUnverifiedEmail: false,
      isPlatformMfaRequired: false,
      isInvalidResetToken: false,
      canRetry: false,
    };
  }
  if (isApiError(error)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    if (PASSWORD_FIELD_ERROR_CODES.has(error.code)) {
      if (!fieldErrors.password) fieldErrors.password = error.message;
      if (!fieldErrors.newPassword) fieldErrors.newPassword = error.message;
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422 ? error.message : null;
    const isUnverifiedEmail = error.code === AUTH_ERROR_CODES.emailNotVerified;
    const isPlatformMfaRequired = error.code === AUTH_ERROR_CODES.platformMfaRequired;
    const isInvalidResetToken = INVALID_RESET_TOKEN_CODES.has(error.code);
    return {
      fieldErrors,
      formError,
      isForbidden: error.isForbidden && !isUnverifiedEmail,
      isUnverifiedEmail,
      isPlatformMfaRequired,
      isInvalidResetToken,
      canRetry: error.status === 0 || error.status >= 500,
    };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : "Something went wrong.",
    isForbidden: false,
    isUnverifiedEmail: false,
    isPlatformMfaRequired: false,
    isInvalidResetToken: false,
    canRetry: true,
  };
}

/** Validates a single Sign In field against `SignInRequestSchema` for blur feedback. */
export function validateSignInField(
  field: "email" | "password",
  value: string,
): string | undefined {
  const result = SignInRequestSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

/** Validates a single Invitation Accept field against `InvitationAcceptRequestSchema`. */
export function validateInvitationAcceptField(
  field: "name" | "password",
  value: string,
): string | undefined {
  const result = InvitationAcceptRequestSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

/** Validates an email address for password recovery forms. */
export function validateEmailField(value: string): string | undefined {
  const result = TenantMemberForgotPasswordRequestSchema.shape.email.safeParse(value);
  return result.success ? undefined : "Enter an email address in the format name@company.com.";
}

/** Validates password confirmation without inventing password length or complexity rules. */
export function validatePasswordConfirmation(
  password: string,
  confirmPassword: string,
): string | undefined {
  if (!confirmPassword) return "Please confirm your new password.";
  if (password !== confirmPassword) return "Passwords do not match.";
  return undefined;
}

/** Resolves the post-sign-in destination: safe `?next=` wins, else mapped `defaultRedirectPath`. */
export function resolvePostSignInDestination(
  nextParam: string | null | undefined,
  defaultRedirectPath: string | null | undefined,
): string {
  return sanitizeReturnPath(nextParam) ?? mapDefaultRedirectPath(defaultRedirectPath);
}

export type DemoSwitcherPresetItem = DemoAuthPresetDto & WorkspaceSwitcherItem;

/** Converts API `DemoAuthPresetDto` rows into `WorkspaceSwitcherPills` items. */
export function toDemoSwitcherItems(
  presets: readonly DemoAuthPresetDto[],
): DemoSwitcherPresetItem[] {
  return presets.map((preset) => ({
    ...preset,
    icon: preset.icon === "qrewAccount" ? "qrewAccount" : undefined,
  }));
}
