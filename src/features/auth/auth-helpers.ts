import { api, isApiError } from "@/api";
import type { WorkspaceSwitcherItem } from "@/components/shell/WorkspaceSwitcherPills";
import {
  AUTH_ERROR_CODES,
  InvitationAcceptRequestSchema,
  SignInRequestSchema,
  TenantMemberForgotPasswordRequestSchema,
  type DemoAuthPresetDto,
} from "@/contracts";
import {
  parseDefaultRedirectPath,
  parseInvitationSignInPath,
  resolveSessionHome,
  sanitizeReturnPath,
  type RedirectFallbackOptions,
} from "@/lib/auth-redirect";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";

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

export interface RedirectSlugLookup {
  listTenants: () => Promise<readonly { id: string; slug: string }[]>;
  getTenantBySlug: (tenantSlug: string) => Promise<{ id: string; slug: string }>;
  listTenantOffices: (tenantId: string) => Promise<readonly { id: string; slug: string }[]>;
  listMyOffices: (tenantId: string) => Promise<readonly { officeId: string; officeSlug: string }[]>;
}

const defaultRedirectSlugLookup: RedirectSlugLookup = {
  listTenants: () => api.account.listTenants(),
  getTenantBySlug: (tenantSlug) => api.account.getPortalSummary(tenantSlug),
  listTenantOffices: (tenantId) => api.tenant.workspace.listOffices(tenantId),
  listMyOffices: (tenantId) => api.tenant.workspace.listMyOffices(tenantId),
};

async function resolveOfficeSlugDestination(
  tenantSlug: string,
  findOfficeSlug: () => Promise<string | undefined>,
): Promise<string> {
  const tenantHome = routes.tenant(tenantSlug as TenantSlug, "overview");
  try {
    const officeSlug = await findOfficeSlug();
    if (!officeSlug) return tenantHome;
    return routes.office(tenantSlug as TenantSlug, officeSlug as OfficeSlug);
  } catch {
    return tenantHome;
  }
}

/**
 * Resolves the post-sign-in destination: safe `?next=` wins, else maps `defaultRedirectPath`
 * and resolves any Qrew tenant/office IDs to wiring slugs via `@/api`.
 */
export async function resolvePostSignInDestination(
  nextParam: string | null | undefined,
  defaultRedirectPath: string | null | undefined,
  options?: RedirectFallbackOptions,
  lookup: RedirectSlugLookup = defaultRedirectSlugLookup,
): Promise<string> {
  const safeNext = sanitizeReturnPath(nextParam);
  if (safeNext) return safeNext;

  const parsed = parseDefaultRedirectPath(defaultRedirectPath, options);
  if (parsed.kind === "resolved") return parsed.path;

  if (parsed.kind === "tenant-office-by-ids") {
    try {
      const tenants = await lookup.listTenants();
      const tenant = tenants.find((t) => t.id === parsed.tenantId);
      if (!tenant) return resolveSessionHome(options);
      return resolveOfficeSlugDestination(tenant.slug, async () => {
        const offices = await lookup.listTenantOffices(tenant.id);
        return offices.find((o) => o.id === parsed.officeId)?.slug;
      });
    } catch {
      return resolveSessionHome(options);
    }
  }

  const tenantHome = routes.tenant(parsed.tenantSlug as TenantSlug, "overview");
  try {
    const tenant = await lookup.getTenantBySlug(parsed.tenantSlug);
    return resolveOfficeSlugDestination(tenant.slug, async () => {
      const assignments = await lookup.listMyOffices(tenant.id);
      return assignments.find((a) => a.officeId === parsed.officeId)?.officeSlug;
    });
  } catch {
    return tenantHome;
  }
}

/**
 * Resolves the destination after accepting a staff invitation, mapping Qrew's `signInPath`
 * (sign-in route or office landing path) onto a valid wiring route.
 */
export async function resolvePostInvitationAcceptDestination(
  signInPath: string | null | undefined,
  tenantSlug: string,
  lookup: RedirectSlugLookup = defaultRedirectSlugLookup,
): Promise<string> {
  const fallbackSignIn = routes.tenantSignIn(tenantSlug);
  const parsedSignIn = parseInvitationSignInPath(signInPath);
  if (parsedSignIn) return parsedSignIn;

  return resolvePostSignInDestination(
    null,
    signInPath,
    { tenantSlug, sessionHome: fallbackSignIn },
    lookup,
  );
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
