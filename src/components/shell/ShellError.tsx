"use client";

import React from "react";
import { Button, EmptyState } from "@/components/ui";
import styles from "./RouteNotFound.module.css";

/**
 * Shown when the session or the route's records could not be loaded (not a 401, which signs the
 * visitor out, and not a 404, which is `RouteNotFound`). It never falls back to demo data.
 */
export function ShellError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const detail = error instanceof Error && error.message ? error.message : "Something went wrong.";
  return (
    <main className={styles.routeNotFound}>
      <EmptyState
        icon="alert"
        title="Could not load your workspace"
        description={detail}
        action={
          <Button variant="primary" size="sm" onClick={onRetry}>
            Try again
          </Button>
        }
      />
    </main>
  );
}
