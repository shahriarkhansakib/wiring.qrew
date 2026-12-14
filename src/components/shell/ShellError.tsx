"use client";

import React from "react";
import { Button, EmptyState } from "@/components/ui";
import { describeShellError } from "./shell-error-message";
import { useShellSignOut } from "./useShellSignOut";
import styles from "./RouteNotFound.module.css";

/**
 * Shown when the session or the route's records could not be loaded (not a 401, which signs the
 * visitor out, and not a 404, which is `RouteNotFound`). It never falls back to demo data, and it
 * always offers Sign out so no failure traps the user.
 */
export function ShellError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { signOut, pending } = useShellSignOut();
  return (
    <main className={styles.routeNotFound}>
      <EmptyState
        icon="alert"
        title="Could not load your workspace"
        description={describeShellError(error)}
        action={
          <div className={styles.actions}>
            <Button variant="primary" size="sm" onClick={onRetry}>
              Try again
            </Button>
            <Button variant="secondary" size="sm" onClick={signOut} disabled={pending}>
              Sign out
            </Button>
          </div>
        }
      />
    </main>
  );
}
