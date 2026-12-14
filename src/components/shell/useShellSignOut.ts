"use client";

import { useCallback } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSignOut, useTenantSignOut } from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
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

/**
 * Sign out without a confirmation dialog, for screens the user must always be able to leave
 * (`ShellError`, the admin denial page). The cache is cleared whether or not the request works.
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
  const slug = signOutTenantSlug(memberTenantSlug, pathname, signInTenantSlug);

  const run = useCallback(() => {
    const done = () => router.push(slug ? routes.tenantSignIn(slug) : routes.signIn());
    const request = slug ? tenantSignOut.mutateAsync(slug) : signOut.mutateAsync();
    void request.catch(() => {}).finally(done);
  }, [router, slug, signOut, tenantSignOut]);

  return { signOut: run, pending: signOut.isPending || tenantSignOut.isPending };
}
