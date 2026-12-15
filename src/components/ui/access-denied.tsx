"use client";

import React from "react";
import Link from "next/link";
import type { AccessCheckReason } from "@/lib/access";
import { routes } from "@/lib/routes";
import { Badge } from "./badge";
import { EmptyState } from "./empty-state";
import { Stack } from "./stack";
import styles from "./access-denied.module.css";
import { terms } from "@/lib/terms";

export interface AccessDeniedProps {
  reason?: Exclude<AccessCheckReason, "loading">;
  backHref?: string;
  backLabel?: string;
  /** Replaces the single back link (tenant and office routes offer the session's workspaces). */
  actions?: React.ReactNode;
  className?: string;
}

const COPY: Record<
  Exclude<AccessCheckReason, "loading">,
  { badge: string; title: string; description: string }
> = {
  "no-grant": {
    badge: "403 · Access Denied",
    title: "You don't have access to this workspace",
    description:
      "Your current role does not include permission to view this page. Contact your administrator if you need access.",
  },
  "not-entitled": {
    badge: "403 · Module Required",
    title: `This feature is not enabled for this ${terms.office}`,
    description:
      `This ${terms.office} does not have the module this page needs. Contact your ${terms.tenant} owner or platform support to enable it.`,
  },
  expired: {
    badge: "403 · Session Expired",
    title: "Your access session has expired",
    description:
      "Your authorization snapshot is no longer valid. Refresh the page or sign in again to continue.",
  },
};

/**
 * Full-page 403 access-denied view rendered by `RouteGuard` when a user lacks permission,
 * the office module, or a valid session for the target route.
 */
export function AccessDenied({
  reason = "no-grant",
  backHref = routes.landing(),
  backLabel = "Go to the Qrew home page",
  actions,
  className = "",
}: AccessDeniedProps) {
  const copy = COPY[reason];
  return (
    <main
      className={`${styles.accessDenied}${className ? ` ${className}` : ""}`}
      data-testid="access-denied"
      data-reason={reason}
    >
      <EmptyState
        icon="shield"
        title={copy.title}
        description={copy.description}
        variant="card"
        action={
          <Stack gap="3" align="center">
            <Badge variant="danger">{copy.badge}</Badge>
            {actions ?? (
              <Link href={backHref} className="btn btn-primary btn-sm">
                {backLabel}
              </Link>
            )}
          </Stack>
        }
      />
    </main>
  );
}
