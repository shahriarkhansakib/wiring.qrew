"use client";

import React, { useEffect } from "react";
import { isApiError, useTenantLanding } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { RouteNotFound } from "@/components/shell/RouteNotFound";
import { Alert, Button, Skeleton, Stack } from "@/components/ui";
import styles from "./Landing.module.css";
import { TenantLandingView } from "./TenantLandingView";

/** Route boundary of /tenant-landing/[tenantSlug]: resolves public landing data through the API. */
export function TenantLandingRouteView({ tenantSlug }: { tenantSlug: string }) {
  const { setShellFlags } = useShellLayout();
  const query = useTenantLanding(tenantSlug);

  useEffect(() => {
    setShellFlags({ workspace: "tenant-landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  if (query.isPending) {
    return (
      <div className={styles.page} aria-busy="true" aria-label="Loading tenant landing">
        <main className={styles.hero}>
          <div className={`${styles.container} ${styles.heroContent}`}>
            <Stack gap="6" align="center">
              <Skeleton height={44} width="60%" />
              <Skeleton height={40} width="45%" />
              <Skeleton height={96} width="100%" />
            </Stack>
          </div>
        </main>
      </div>
    );
  }

  if (query.isError) {
    if (isApiError(query.error) && query.error.status === 404) {
      return <RouteNotFound missing="tenant" />;
    }
    return (
      <div className={styles.page}>
        <main className={styles.hero}>
          <div className={`${styles.container} ${styles.feedbackWrap}`}>
            <Alert
              variant="danger"
              title="Unable to load tenant portal"
              description={
                query.error instanceof Error
                  ? query.error.message
                  : "Could not load tenant landing details."
              }
              action={
                <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
                  Retry
                </Button>
              }
            />
          </div>
        </main>
      </div>
    );
  }

  return <TenantLandingView landing={query.data} />;
}
