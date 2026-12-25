import { api, isApiError } from "@/api";
import {
  AcceptTenantInvitationRequestSchema,
  type InvitationStatus,
  type TenantPortalAccessContextDto,
} from "@/contracts";
import { parseInvitationSignInPath } from "@/lib/auth-redirect";
import { routes } from "@/lib/routes";
import { terms } from "@/lib/terms";
import {
  extractAuthApiErrors,
  resolvePostSignInDestination,
  type RedirectSlugLookup,
} from "./auth-helpers";

/** Validates a single Invitation Accept field against `AcceptTenantInvitationRequestSchema`. */
export function validateInvitationAcceptField(
  field: "name" | "password",
  value: string,
): string | undefined {
  const result = AcceptTenantInvitationRequestSchema.shape[field].safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
}

/**
 * The error to show when accepting an invitation fails. Someone who ticked "I already have an
 * account here" without having one sees no name and password fields, so the message says what to do.
 */
export function getInvitationAcceptFormError(
  error: unknown,
  saysHasAccount: boolean,
): string | null {
  if (saysHasAccount && isApiError(error) && error.status === 422) {
    return "There is no account for this email here yet. Untick “I already have an account here”, then set your name and a password.";
  }
  return extractAuthApiErrors(error).formError;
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

/**
 * Resolves the destination after accepting a staff invitation, mapping Qrew's `defaultRedirectPath`
 * (sign-in route or office landing path) onto a valid wiring route.
 */
export async function resolvePostInvitationAcceptDestination(
  defaultRedirectPath: string | null | undefined,
  tenantSlug: string,
  lookup?: RedirectSlugLookup,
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

const existingAccountSignIn = (tenantSlug: string) =>
  `${routes.tenantSignIn(tenantSlug)}?reason=existing_account`;

/**
 * Where to go after accepting. Qrew opens a session for a new account only. Someone who already had
 * one is sent to sign in, where the notice says that their existing password still applies: the
 * name and password they may have typed here were not used.
 */
export async function resolveAcceptedInvitationDestination(
  accepted: { readonly defaultRedirectPath: string },
  tenantSlug: string,
  invitedEmail: string,
  readSession: (
    tenantSlug: string,
  ) => Promise<Pick<TenantPortalAccessContextDto, "membership">> = (slug) =>
    api.auth.getTenantAccessContext(slug),
  lookup?: RedirectSlugLookup,
): Promise<string> {
  // The mock signs nobody in after a tenant invitation and says so with a sign-in path.
  const signInPath = parseInvitationSignInPath(accepted.defaultRedirectPath);
  if (signInPath) return signInPath;

  try {
    const { membership } = await readSession(tenantSlug);
    // The session can also belong to someone else who is signed in on this device.
    if (membership.email.trim().toLowerCase() !== invitedEmail.trim().toLowerCase()) {
      return existingAccountSignIn(tenantSlug);
    }
  } catch (error) {
    if (isApiError(error) && error.status === 401) {
      return existingAccountSignIn(tenantSlug);
    }
    // Unknown (offline, server error): go on, and the workspace page sorts it out.
  }
  return resolvePostInvitationAcceptDestination(accepted.defaultRedirectPath, tenantSlug, lookup);
}
