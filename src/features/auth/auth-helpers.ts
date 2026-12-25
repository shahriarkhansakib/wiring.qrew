import { api, API_MODE, isApiError } from "@/api";
import type { WorkspaceSwitcherItem } from "@/components/shell/WorkspaceSwitcherPills";
import {
  AcceptTenantInvitationRequestSchema,
  AUTH_ERROR_CODES,
  SignInRequestSchema,
  TenantMemberForgotPasswordRequestSchema,
  type AccessContextDto,
  type DemoAuthPresetDto,
  type InvitationStatus,
  type TenantPortalAccessContextDto,
} from "@/contracts";
export {
  extractTwoFactorApiErrors,
  validateTwoFactorCode,
  type ExtractedTwoFactorErrors,
  type TwoFactorVerifyMode,
} from "./two-factor-helpers";
import {
  parseDefaultRedirectPath,
  parseInvitationSignInPath,
  resolveSessionHome,
  sanitizeReturnPath,
  type RedirectFallbackOptions,
} from "@/lib/auth-redirect";
import { landingHref, resolveLanding, type LandingOfficeItem } from "@/lib/landing";
import { canOpenTenantOverview, officeHomePath, openableOffices } from "@/lib/member-landing";
import { routes } from "@/lib/routes";
import type { TenantSlug } from "@/lib/slugs";
import { terms } from "@/lib/terms";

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

/** Validates a single Invitation Accept field against `AcceptTenantInvitationRequestSchema`. */
export function validateInvitationAcceptField(
  field: "name" | "password",
  value: string,
): string | undefined {
  const result = AcceptTenantInvitationRequestSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

export interface InvitationStatusNotice {
  readonly variant: "info" | "warning" | "danger";
  readonly title: string;
  readonly description: string;
}

/**
 * Returns the UI notice for non-pending invitation statuses (`accepted`, `expired`, `revoked`),
 * or `null` when the invitation is `pending` and ready to be accepted.
 */
export function getInvitationStatusNotice(
  status: InvitationStatus,
  officeName?: string | null,
): InvitationStatusNotice | null {
  switch (status) {
    case "pending":
      return null;
    case "accepted":
      return {
        variant: "info",
        title: "Invitation already accepted",
        description:
          "This invitation has already been accepted. Sign in with your staff account to continue.",
      };
    case "expired":
      return {
        variant: "warning",
        title: "Invitation expired",
        description: officeName
          ? `This invitation link has expired. Ask the ${terms.office} owner or administrator to send a new invitation to ${officeName}.`
          : `This invitation link has expired. Ask your ${terms.tenant} administrator to send a new invitation.`,
      };
    case "revoked":
      return {
        variant: "danger",
        title: "Invitation revoked",
        description: officeName
          ? `This invitation has been revoked and can no longer be used. Ask the ${terms.office} owner or administrator to send a new invitation if you still need access to ${officeName}.`
          : `This invitation has been revoked by your ${terms.tenant} administrator and can no longer be used. Ask them to send a new invitation if you still need access.`,
      };
  }
}

/** Maps invitation preview errors (including Qrew 404 for unknown tokens) to user-facing copy. */
export function getInvitationPreviewErrorMessage(error: unknown): string {
  if (isApiError(error) && error.status === 404) {
    return "This invitation link is not valid.";
  }
  return error instanceof Error ? error.message : "Could not verify this invitation link.";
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
  listMyOffices: (tenantId: string) => Promise<readonly (LandingOfficeItem & { id: string })[]>;
  /** `null` where there is no tenant session to restrict (mock mode). */
  getTenantAccess: (
    tenantSlug: string,
  ) => Promise<Pick<TenantPortalAccessContextDto, "entryScope" | "membership" | "tenant"> | null>;
}

const defaultRedirectSlugLookup: RedirectSlugLookup = {
  listTenants: () => api.account.listTenants(),
  getTenantBySlug: (tenantSlug) => api.account.getPortalSummary(tenantSlug),
  listMyOffices: (tenantId) => api.tenant.workspace.listMyOffices(tenantId),
  getTenantAccess: async (tenantSlug) =>
    API_MODE === "http" ? api.auth.getTenantAccessContext(tenantSlug) : null,
};

const TENANT_OVERVIEW_PATH_RE = /^\/tenant\/([^/?#]+)(?:\/overview)?\/?(?:[?#]|$)/;

/**
 * Keeps office-scoped members off the tenant overview: they go to their first office, or to the
 * workspace page, which shows "No workspace assigned yet" or a retry.
 */
async function guardTenantOverview(
  path: string,
  isMemberFlow: boolean,
  lookup: RedirectSlugLookup,
): Promise<string> {
  const match = TENANT_OVERVIEW_PATH_RE.exec(path);
  if (!match) return path;
  try {
    const tenantSlug = decodeURIComponent(match[1]);
    const access = await lookup.getTenantAccess(tenantSlug);
    if (!access || canOpenTenantOverview(access)) return path;
    const tenant = await lookup.getTenantBySlug(tenantSlug);
    const offices = await lookup.listMyOffices(tenant.id);
    return landingHref(
      resolveLanding({
        entry: "tenant-portal",
        tenantSlug,
        accessContext: access,
        offices,
      }),
    );
  } catch {
    // Unknown access: a member waits on the workspace page rather than seeing a 403.
    return isMemberFlow ? routes.tenantWorkspace(match[1]) : path;
  }
}

/** The office route for an id in `my-offices`, or the tenant overview (still to be guarded). */
async function resolveOfficeDestination(
  tenant: { id: string; slug: string },
  officeId: string,
  lookup: RedirectSlugLookup,
): Promise<string> {
  const tenantHome = routes.tenant(tenant.slug as TenantSlug, "overview");
  try {
    const offices = openableOffices(await lookup.listMyOffices(tenant.id));
    const office = offices.find((o) => o.id === officeId);
    return office ? officeHomePath(tenant.slug, office) : tenantHome;
  } catch {
    return tenantHome;
  }
}

async function resolveDefaultDestination(
  defaultRedirectPath: string | null | undefined,
  options: RedirectFallbackOptions | undefined,
  lookup: RedirectSlugLookup,
): Promise<string> {
  const parsed = parseDefaultRedirectPath(defaultRedirectPath, options);
  if (parsed.kind === "resolved") return parsed.path;

  if (parsed.kind === "tenant-office-by-ids") {
    try {
      const tenants = await lookup.listTenants();
      const tenant = tenants.find((t) => t.id === parsed.tenantId);
      if (!tenant) return resolveSessionHome(options);
      return await resolveOfficeDestination(tenant, parsed.officeId, lookup);
    } catch {
      return resolveSessionHome(options);
    }
  }

  try {
    const tenant = await lookup.getTenantBySlug(parsed.tenantSlug);
    return await resolveOfficeDestination(tenant, parsed.officeId, lookup);
  } catch {
    return routes.tenant(parsed.tenantSlug as TenantSlug, "overview");
  }
}

/**
 * Resolves the post-sign-in destination for a universal account (`/sign-in`), honoring a safe
 * `?next=` return path or delegating to `resolveLanding`.
 */
export function resolveUniversalPostSignInDestination(
  nextParam: string | null | undefined,
  accessContext: Pick<AccessContextDto, "principalType" | "platformRoleKey">,
): string {
  return (
    sanitizeReturnPath(nextParam) ??
    landingHref(resolveLanding({ entry: "universal", accessContext }))
  );
}

/**
 * Resolves the post-sign-in destination for a tenant-portal member (`/t/{slug}/sign-in`),
 * honoring a safe `?next=` (unless it targets a forbidden tenant overview) or delegating to
 * `resolveLanding` with the member's `my-offices` list.
 */
export async function resolveTenantPostSignInDestination(
  nextParam: string | null | undefined,
  tenantSlug: string,
  accessContext: Pick<TenantPortalAccessContextDto, "entryScope" | "membership" | "tenant">,
  lookup: Pick<RedirectSlugLookup, "listMyOffices"> = defaultRedirectSlugLookup,
): Promise<string> {
  const safeNext = sanitizeReturnPath(nextParam);
  if (safeNext) {
    const isOverviewTarget = TENANT_OVERVIEW_PATH_RE.test(safeNext);
    if (!isOverviewTarget || canOpenTenantOverview(accessContext)) {
      return safeNext;
    }
  }
  try {
    const offices = await lookup.listMyOffices(accessContext.tenant.id);
    return landingHref(
      resolveLanding({
        entry: "tenant-portal",
        tenantSlug,
        accessContext,
        offices,
      }),
    );
  } catch {
    return routes.tenantWorkspace(tenantSlug);
  }
}

/**
 * Resolves the post-sign-in destination: safe `?next=` wins, else maps `defaultRedirectPath`
 * and resolves any Qrew tenant/office IDs to wiring slugs via `@/api`. Either way a member who
 * cannot open the tenant overview is never sent there.
 */
export async function resolvePostSignInDestination(
  nextParam: string | null | undefined,
  defaultRedirectPath: string | null | undefined,
  options?: RedirectFallbackOptions,
  lookup: RedirectSlugLookup = defaultRedirectSlugLookup,
): Promise<string> {
  const destination =
    sanitizeReturnPath(nextParam) ??
    (await resolveDefaultDestination(defaultRedirectPath, options, lookup));
  return guardTenantOverview(destination, Boolean(options?.tenantSlug), lookup);
}

/**
 * Resolves the destination after accepting a staff invitation, mapping Qrew's `defaultRedirectPath`
 * (sign-in route or office landing path) onto a valid wiring route.
 */
export async function resolvePostInvitationAcceptDestination(
  defaultRedirectPath: string | null | undefined,
  tenantSlug: string,
  lookup: RedirectSlugLookup = defaultRedirectSlugLookup,
): Promise<string> {
  const fallbackSignIn = routes.tenantSignIn(tenantSlug);
  const parsedSignIn = parseInvitationSignInPath(defaultRedirectPath);
  if (parsedSignIn) return parsedSignIn;

  return resolvePostSignInDestination(
    null,
    defaultRedirectPath,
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
