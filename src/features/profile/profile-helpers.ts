import { isApiError } from "@/api";
import {
  AUTH_ERROR_CODES,
  type PersonalAppearanceOverrideDto,
  type ProfileContextQuery,
  type ProfileWorkspace,
  type ThemeColorMode,
  type UpdateProfileAppearanceRequest,
} from "@/contracts";
import type { ProfileRouteContext } from "@/lib/routes";
import type { PersonalThemeOverride } from "@/lib/theme-governance";
import type { WorkspaceId } from "@/lib/types";
import type { ColorModePreference } from "@/theme";
import { terms } from "@/lib/terms";

export interface AvatarSwatchOption {
  id: string;
  color: string;
  title: string;
  legacyMatches: readonly string[];
}

export const AVATAR_SWATCHES: readonly AvatarSwatchOption[] = [
  {
    id: "teal",
    color: "var(--brand-teal)",
    title: "Deep Teal (Super Admin)",
    legacyMatches: ["var(--brand-teal)", "var(--accent-default)"],
  },
  {
    id: "blue",
    color: "var(--brand-blue)",
    title: "Muted Blue (Platform)",
    legacyMatches: ["var(--brand-blue)"],
  },
  {
    id: "purple",
    color: "var(--brand-purple)",
    title: `Muted Violet (${terms.Tenant})`,
    legacyMatches: ["var(--brand-purple)"],
  },
  {
    id: "success",
    color: "var(--status-success-text)",
    title: `Sage Green (${terms.Office})`,
    legacyMatches: ["var(--status-success-text)"],
  },
  {
    id: "orange",
    color: "var(--brand-orange)",
    title: `Muted Amber (${terms.Office} Admin)`,
    legacyMatches: ["var(--brand-orange)"],
  },
  {
    id: "danger",
    color: "var(--status-danger-text)",
    title: `Dusty Rose (${terms.Office} Config)`,
    legacyMatches: ["var(--status-danger-text)"],
  },
  {
    id: "dark",
    color: "var(--brand-dark)",
    title: "Forest Slate",
    legacyMatches: ["var(--brand-dark)"],
  },
];

export type ProfileTabId = "profile" | "appearance" | "security";

export interface ExtractedProfileErrors {
  fieldErrors: Record<string, string>;
  formError: string | null;
}

const VALID_WORKSPACES = new Set<ProfileWorkspace>([
  "landing",
  "tenant-landing",
  "qrew-account",
  "platform",
  "super-admin",
  "tenant",
  "tenant-super-admin",
  "office-config",
  "office",
  "office-admin",
  "department",
  "member",
  "docs",
]);

export function resolveProfileTab(tabParam?: string | null): ProfileTabId {
  if (tabParam === "appearance" || tabParam === "security") return tabParam;
  return "profile";
}

export function resolveProfileWorkspace(
  wsParam?: string | null,
  sessionWs?: string | null,
): WorkspaceId {
  const candidate = (wsParam || sessionWs || "platform").trim() as ProfileWorkspace;
  return (VALID_WORKSPACES.has(candidate) ? candidate : "platform") as WorkspaceId;
}

export function parseSessionContextJson(raw: string): ProfileRouteContext {
  try {
    const parsed = JSON.parse(raw) as ProfileRouteContext;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function buildProfileApiContext(params: {
  workspace: WorkspaceId;
  tenantIdParam?: string | null;
  officeIdParam?: string | null;
  deptIdParam?: string | null;
  userIdParam?: string | null;
  sessionContext: ProfileRouteContext;
}): ProfileContextQuery {
  const tenantId = params.tenantIdParam?.trim() || params.sessionContext.tenantId?.trim() || undefined;
  const officeId = params.officeIdParam?.trim() || params.sessionContext.officeId?.trim() || undefined;
  const deptId = params.deptIdParam?.trim() || params.sessionContext.deptId?.trim() || undefined;
  const userId = params.userIdParam?.trim() || params.sessionContext.userId?.trim() || undefined;

  return {
    workspace: params.workspace as ProfileWorkspace,
    ...(tenantId ? { tenantId } : {}),
    ...(officeId ? { officeId } : {}),
    ...(deptId ? { deptId } : {}),
    ...(userId ? { userId } : {}),
  };
}

export function extractProfileApiErrors(error: unknown, fallback: string): ExtractedProfileErrors {
  if (!error) return { fieldErrors: {}, formError: null };
  if (isApiError(error)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422
        ? error.message || fallback
        : null;
    return { fieldErrors, formError };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : fallback,
  };
}

export function validateProfileFields(input: {
  name: string;
  email: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim();
  if (!cleanName) {
    errors.name = "Full name is required.";
  } else if (cleanName.length > 120) {
    errors.name = "Full name must be 120 characters or fewer.";
  }
  if (!cleanEmail) {
    errors.email = "Email address is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    errors.email = "Enter an email address in the format name@company.com.";
  }
  return errors;
}

export function validatePasswordFields(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.currentPassword) {
    errors.currentPassword = "Current password is required.";
  }
  if (!input.newPassword) {
    errors.newPassword = "New password is required.";
  } else if (input.newPassword.length < 8) {
    errors.newPassword = "New password must be at least 8 characters long.";
  } else if (input.currentPassword && input.newPassword === input.currentPassword) {
    errors.newPassword = "New password must be different from your current password.";
  }
  if (!input.confirmPassword) {
    errors.confirmPassword = "Please confirm your new password.";
  } else if (input.newPassword && input.confirmPassword !== input.newPassword) {
    errors.confirmPassword = "New password and confirmation do not match.";
  }
  return errors;
}

export function normalizeTwoFactorCode(raw: string): string {
  return raw.replace(/\s+/g, "");
}

/** Extracts the Base32 `secret` query parameter from an `otpauth://` TOTP URI. */
export function extractTotpSecret(totpURI: string): string | null {
  try {
    const parsed = new URL(totpURI);
    const secret = parsed.searchParams.get("secret")?.trim();
    return secret ? secret : null;
  } catch {
    return null;
  }
}

/** Maps Better Auth 2FA enrollment/disable errors to clear inline messages. */
export function formatTwoFactorEnrollmentError(error: unknown, fallback: string): string {
  if (!error) return fallback;
  if (isApiError(error)) {
    if (error.status === 429 || error.code === AUTH_ERROR_CODES.accountTemporarilyLocked) {
      return "Too many failed attempts. Your account is temporarily locked for 15 minutes.";
    }
    if (error.code === AUTH_ERROR_CODES.tooManyAttempts) {
      return "Too many invalid attempts. Close this dialog and start two-factor setup again.";
    }
    if (error.code === AUTH_ERROR_CODES.invalidPassword) {
      return "Current password is incorrect.";
    }
    if (
      error.code === AUTH_ERROR_CODES.invalidTwoFactorCode ||
      error.code === AUTH_ERROR_CODES.invalidCode ||
      error.status === 401
    ) {
      return error.message || "Invalid 6-digit verification code. Check your authenticator app and try again.";
    }
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export function isSwatchSelected(currentBg: string, swatch: AvatarSwatchOption): boolean {
  const normalized = currentBg.trim().toLowerCase();
  return (
    normalized === swatch.color.toLowerCase() ||
    swatch.legacyMatches.some((match) => match.toLowerCase() === normalized)
  );
}

export function buildAppearanceSyncPayload(
  globalMode: ColorModePreference | null,
  override: PersonalThemeOverride,
): UpdateProfileAppearanceRequest {
  const mappedMode: ThemeColorMode | null =
    globalMode === "light" || globalMode === "dark" || globalMode === "auto" ? globalMode : null;
  const preference: PersonalAppearanceOverrideDto = {
    presetId: override.presetId,
    customPresets: override.customPresets.map((preset) => ({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      isBuiltIn: preset.isBuiltIn,
      ...(preset.basedOnId ? { basedOnId: preset.basedOnId } : {}),
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt,
      seeds: preset.seeds as unknown as Record<string, unknown>,
      ...(preset.overrides
        ? {
            overrides: {
              ...(preset.overrides.light
                ? { light: preset.overrides.light as Record<string, string> }
                : {}),
              ...(preset.overrides.dark
                ? { dark: preset.overrides.dark as Record<string, string> }
                : {}),
            },
          }
        : {}),
    })),
    customRules: override.customRules.map((rule) => ({
      id: rule.id,
      label: rule.label,
      matchType: rule.matchType,
      pattern: rule.pattern,
      presetId: rule.presetId,
      mode: rule.mode,
      enabled: rule.enabled,
    })),
    useCustomRules: override.useCustomRules,
  };

  return {
    globalMode: mappedMode,
    presetId: preference.presetId,
    customPresets: preference.customPresets,
    customRules: preference.customRules,
    useCustomRules: preference.useCustomRules,
  };
}
