import { isApiError } from "@/api";
import type { WorkspaceSwitcherItem } from "@/components/shell/WorkspaceSwitcherPills";
import {
  SignInRequestSchema,
  SignUpRequestSchema,
  type DemoAuthPresetDto,
} from "@/contracts";

export interface ExtractedAuthApiErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
  isForbidden: boolean;
  canRetry: boolean;
}

/** Maps `ApiError` failures into inline field errors (`422` / `409`) and alert state. */
export function extractAuthApiErrors(error: unknown): ExtractedAuthApiErrors {
  if (!error) {
    return { fieldErrors: {}, formError: null, isForbidden: false, canRetry: false };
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
    return {
      fieldErrors,
      formError,
      isForbidden: error.isForbidden,
      canRetry: error.status === 0 || error.status >= 500,
    };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : "Something went wrong.",
    isForbidden: false,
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

/** Validates a single Sign Up field against `SignUpRequestSchema` for blur feedback. */
export function validateSignUpField(
  field: "name" | "email" | "password",
  value: string,
): string | undefined {
  const result = SignUpRequestSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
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
