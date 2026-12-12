import { isApiError } from "@/api";
import type { WorkspaceSwitcherItem } from "@/components/shell/WorkspaceSwitcherPills";
import {
  AUTH_ERROR_CODES,
  InvitationAcceptRequestSchema,
  SignInRequestSchema,
  type DemoAuthPresetDto,
} from "@/contracts";
import { mapDefaultRedirectPath, sanitizeReturnPath } from "@/lib/auth-redirect";

export interface ExtractedAuthApiErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
  isForbidden: boolean;
  isUnverifiedEmail: boolean;
  isPlatformMfaRequired: boolean;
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
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422 ? error.message : null;
    const isUnverifiedEmail = error.code === AUTH_ERROR_CODES.emailNotVerified;
    const isPlatformMfaRequired = error.code === AUTH_ERROR_CODES.platformMfaRequired;
    return {
      fieldErrors,
      formError,
      isForbidden: error.isForbidden && !isUnverifiedEmail,
      isUnverifiedEmail,
      isPlatformMfaRequired,
      canRetry: error.status === 0 || error.status >= 500,
    };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : "Something went wrong.",
    isForbidden: false,
    isUnverifiedEmail: false,
    isPlatformMfaRequired: false,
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
