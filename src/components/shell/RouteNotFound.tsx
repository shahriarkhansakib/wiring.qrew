"use client";

import { useClientHost } from "@/api";
import React from "react";
import Link from "next/link";
import { useAccess } from "@/components/providers/AccessProvider";
import { Button } from "@/components/ui";
import { EmptyState } from "@/components/ui/Badges";
import type { RouteEntity } from "@/lib/route-resolver";
import { routes } from "@/lib/routes";
import { useTerms, type TermsDictionary } from "@/lib/terms";
import { useShellSignOut } from "./useShellSignOut";
import styles from "./RouteNotFound.module.css";

function getRouteNotFoundCopy(
  t: TermsDictionary,
): Record<RouteEntity, { title: string; description: string }> {
  return {
    tenant: {
      title: `${t.Tenant} not found`,
      description: `No ${t.tenant} has this address. It may have been deleted, or the link is old.`,
    },
    office: {
      title: `${t.Office} not found`,
      description: `This ${t.tenant} has no ${t.office} at this address. It may have been deleted, or the link is old.`,
    },
    department: {
      title: "Department not found",
      description: "No department matches this link. It may have been deleted, or the link is old.",
    },
    member: {
      title: `${t.Member} not found`,
      description: `No ${t.member} matches this link. They may have been removed, or the link is old.`,
    },
  };
}

/** A tenant member cannot use the Qrew home page: their workspace and Sign out instead. */
function MemberExit({ tenantSlug }: { tenantSlug: string }) {
  const { signOut, pending } = useShellSignOut(tenantSlug);
  return (
    <div className={styles.actions}>
      <Link href={routes.tenantWorkspace(tenantSlug)} className="btn btn-primary btn-sm">
        Go to my workspace
      </Link>
      <Button variant="secondary" size="sm" onClick={signOut} disabled={pending}>
        Sign out
      </Button>
    </div>
  );
}

/** Shown for an unknown slug or id. It never shows another record instead, and never redirects. */
export function RouteNotFound({ missing }: { missing: RouteEntity }) {
  const { signInTenantSlug } = useAccess();
  const host = useClientHost();
  const t = useTerms();
  const copy = getRouteNotFoundCopy(t);
  return (
    <main className={styles.routeNotFound}>
      <EmptyState
        title={copy[missing].title}
        description={copy[missing].description}
        action={
          signInTenantSlug ? (
            <MemberExit tenantSlug={signInTenantSlug} />
          ) : host.kind === "qrew" ? (
            <Link href={routes.landing()} className="btn btn-primary btn-sm">
              Go to the Qrew home page
            </Link>
          ) : host.kind === "client" ? (
            <Link href={routes.tenantSignIn(host.tenantSlug)} className="btn btn-primary btn-sm">
              Go to sign in
            </Link>
          ) : null
        }
      />
    </main>
  );
}
