"use client";

import React from "react";
import Link from "next/link";
import { Button, EmptyState } from "@/components/ui";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import { useShellSignOut } from "./useShellSignOut";
import styles from "./RouteNotFound.module.css";

/**
 * A platform administrator opened a tenant or office route. Qrew keeps admin and customer
 * accounts apart, so there is nothing to load here; the page says so and offers the way out.
 */
export function AdminCustomerAccessDenied() {
  const { signOut, pending } = useShellSignOut();
  const t = useTerms();
  return (
    <main className={styles.routeNotFound}>
      <EmptyState
        icon="alert"
        title="Admins cannot open customer workspaces"
        description={`This account is a Qrew platform administrator. Customer workspaces need a customer account, so use a separate email for any ${t.tenant} you own.`}
        action={
          <div className={styles.actions}>
            <Link href={routes.platform("tenants")} className="btn btn-primary btn-sm">
              Back to All {t.Tenants}
            </Link>
            <Button variant="secondary" size="sm" onClick={signOut} disabled={pending}>
              Sign out
            </Button>
          </div>
        }
      />
    </main>
  );
}
