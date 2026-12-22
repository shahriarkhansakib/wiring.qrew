"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  CLIENT_ERROR_CODES,
  isAlreadySignedOutError,
  isApiError,
  useClientHost,
  useSignOut,
  useTenantSignOut,
} from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { type ToastType, useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { routes } from "@/lib/routes";

/** `/t/{slug}/...` is a tenant portal session; every other route uses the universal account. */
export function tenantPortalSlug(pathname: string): string | null {
  const [root, slug] = pathname.replace(/^\/+/, "").split("/");
  return root === "t" && slug ? decodeURIComponent(slug) : null;
}

/**
 * The tenant whose member session to end, or `null` for the universal account. Members also work
 * outside `/t/...` (office routes), where only the session says who they are.
 */
export function signOutTenantSlug(
  override: string | null | undefined,
  pathname: string,
  sessionTenantSlug: string | null,
): string | null {
  if (override !== undefined) return override;
  return tenantPortalSlug(pathname) ?? sessionTenantSlug;
}

/** Explicit sign-out destination: `/t/{slug}/sign-in` for tenant members, `/sign-in` otherwise. */
export function resolveSignOutDestination(memberTenantSlug: string | null): string {
  return memberTenantSlug ? routes.tenantSignIn(memberTenantSlug) : routes.signIn();
}

export interface ExecuteSignOutParams {
  memberTenantSlug: string | null;
  signOut: () => Promise<unknown>;
  tenantSignOut: (slug: string) => Promise<unknown>;
  navigate: (url: string) => void;
  showToast: (message: string, type?: ToastType) => void;
}

/**
 * Runs the sign-out request: on success shows a `"Signed out"` toast and navigates to the
 * destination sign-in page; on failure shows an error toast and keeps the user signed in.
 */
export async function executeSignOut({
  memberTenantSlug,
  signOut,
  tenantSignOut,
  navigate,
  showToast,
}: ExecuteSignOutParams): Promise<boolean> {
  try {
    if (memberTenantSlug) {
      await tenantSignOut(memberTenantSlug);
    } else {
      await signOut();
    }
    showToast("Signed out", "info");
    navigate(resolveSignOutDestination(memberTenantSlug));
    return true;
  } catch (err) {
    if (isAlreadySignedOutError(err)) {
      showToast("Signed out", "info");
      navigate(resolveSignOutDestination(memberTenantSlug));
      return true;
    }
    const message =
      isApiError(err) && err.code === CLIENT_ERROR_CODES.network
        ? err.message
        : "Could not sign out. Please try again.";
    showToast(message, "danger");
    return false;
  }
}

/**
 * Sign out without a confirmation dialog, for screens the user must always be able to leave
 * (`ShellError`, the admin denial page, or after `Topbar` confirmation). On failure, the session
 * and cache stay intact and an error toast is shown.
 */
export function useShellSignOut(
  /** Overrides the detected session: a tenant slug for a member, `null` for a universal account. */
  memberTenantSlug?: string | null,
) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const signOut = useSignOut();
  const tenantSignOut = useTenantSignOut();
  const { signInTenantSlug } = useAccess();
  const { showToast } = useUiFeedback();
  const host = useClientHost();
  // A client address only has company sessions, and no universal sign-in to end up on.
  const slug =
    signOutTenantSlug(memberTenantSlug, pathname, signInTenantSlug) ??
    (host.kind === "client" ? host.tenantSlug : null);

  const run = useCallback(() => {
    void executeSignOut({
      memberTenantSlug: slug,
      signOut: () => signOut.mutateAsync(),
      tenantSignOut: (tenantSlug) => tenantSignOut.mutateAsync(tenantSlug),
      navigate: (url) => router.push(url),
      showToast,
    });
  }, [router, showToast, slug, signOut, tenantSignOut]);

  return { signOut: run, pending: signOut.isPending || tenantSignOut.isPending };
}
