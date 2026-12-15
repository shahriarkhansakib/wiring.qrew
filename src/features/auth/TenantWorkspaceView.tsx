"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { isApiError, useMyOffices, useTenantAccessContext } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { RouteSuspenseFallback } from "@/components/shell/RouteSuspenseFallback";
import { useShellSignOut } from "@/components/shell/useShellSignOut";
import { Button, EmptyState, Stack } from "@/components/ui";
import { routes } from "@/lib/routes";
import { resolveTenantWorkspaceState } from "./tenant-workspace-state";
import styles from "./Auth.module.css";
import { useTerms } from "@/lib/terms";

export function TenantWorkspaceView({ tenantSlug }: { tenantSlug: string }) {
  const terms = useTerms();
  const router = useRouter();
  const { setShellFlags } = useShellLayout();
  const access = useTenantAccessContext(tenantSlug);
  const offices = useMyOffices(access.data?.tenant.id ?? "");
  const { signOut, pending } = useShellSignOut(
    access.data?.actorKind === "universal_user" ? null : tenantSlug,
  );
  const state = resolveTenantWorkspaceState(tenantSlug, access, offices);
  const redirectTo = state.kind === "redirect" ? state.to : null;

  useEffect(() => {
    setShellFlags({ workspace: "landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  useEffect(() => {
    if (isApiError(access.error) && access.error.status === 401) {
      router.replace(routes.tenantSignIn(tenantSlug));
    }
  }, [access.error, router, tenantSlug]);

  if (state.kind === "loading" || state.kind === "redirect") return <RouteSuspenseFallback />;

  const failed = state.kind === "error";
  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <EmptyState
          variant="card"
          icon={failed ? "alert" : "building2"}
          title={failed ? "Could not load your workspace" : "No workspace assigned yet"}
          description={
            failed
              ? state.message
              : `Your account is active, but no ${terms.office} has been assigned to you. Ask your administrator to assign one, then sign in again.`
          }
          action={
            <Stack direction="horizontal" gap="2" wrap>
              {failed ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    void (access.error ? access.refetch() : offices.refetch());
                  }}
                >
                  Try again
                </Button>
              ) : null}
              <Button variant="secondary" size="sm" onClick={signOut} disabled={pending}>
                Sign out
              </Button>
            </Stack>
          }
        />
      </main>
    </div>
  );
}
