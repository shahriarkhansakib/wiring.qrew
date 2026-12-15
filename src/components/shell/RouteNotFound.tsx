"use client";

import React from "react";
import Link from "next/link";
import { useAccess } from "@/components/providers/AccessProvider";
import { Button } from "@/components/ui";
import { EmptyState } from "@/components/ui/Badges";
import type { RouteEntity } from "@/lib/route-resolver";
import { routes } from "@/lib/routes";
import { useShellSignOut } from "./useShellSignOut";
import styles from "./RouteNotFound.module.css";

const COPY: Record<RouteEntity, { title: string; description: string }> = {
  tenant: {
    title: "Organization not found",
    description: "No organization has this address. It may have been deleted, or the link is old.",
  },
  office: {
    title: "Office not found",
    description:
      "This organization has no office at this address. It may have been deleted, or the link is old.",
  },
  department: {
    title: "Department not found",
    description: "No department matches this link. It may have been deleted, or the link is old.",
  },
  member: {
    title: "Member not found",
    description: "No member matches this link. They may have been removed, or the link is old.",
  },
};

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
  return (
    <main className={styles.routeNotFound}>
      <EmptyState
        title={COPY[missing].title}
        description={COPY[missing].description}
        action={
          signInTenantSlug ? (
            <MemberExit tenantSlug={signInTenantSlug} />
          ) : (
            <Link href={routes.landing()} className="btn btn-primary btn-sm">
              Go to the Qrew home page
            </Link>
          )
        }
      />
    </main>
  );
}
