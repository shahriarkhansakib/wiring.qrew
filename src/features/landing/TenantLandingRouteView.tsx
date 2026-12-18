"use client";

import React, { useEffect } from "react";
import { API_MODE, isApiError, useTenantLanding, useTenantPortalSummary } from "@/api";
import { useShellLayout } from "@/components/providers/ShellLayoutProvider";
import { RouteNotFound } from "@/components/shell/RouteNotFound";
import { Alert, Button, Skeleton, Stack } from "@/components/ui";
import { useTerms } from "@/lib/terms";
import styles from "./Landing.module.css";
import { HttpTenantLandingView, TenantLandingView } from "./TenantLandingView";

/** Route boundary of /tenant-landing/[tenantSlug]: resolves public landing data through the API. */
export function TenantLandingRouteView({ tenantSlug }: { tenantSlug: string }) {
  const terms = useTerms();
  const { setShellFlags } = useShellLayout();
  const isHttpMode = API_MODE === "http";
  const portalQuery = useTenantPortalSummary(tenantSlug, { enabled: isHttpMode });
  const mockLandingQuery = useTenantLanding(tenantSlug, { enabled: !isHttpMode });
  const query = isHttpMode ? portalQuery : mockLandingQuery;

  useEffect(() => {
    setShellFlags({ workspace: "tenant-landing", isLandingMode: true, isProfileMode: false });
  }, [setShellFlags]);

  if (query.isPending) {
    return (
      <div className={styles.page} aria-busy="true" aria-label={`Loading ${terms.tenant} landing`}>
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
              title={`Unable to load ${terms.tenant} portal`}
              description={
                query.error instanceof Error
                  ? query.error.message
                  : `Could not load ${terms.tenant} landing details.`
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

  if (isHttpMode) {
    return portalQuery.data ? <HttpTenantLandingView portal={portalQuery.data} /> : null;
  }

  return mockLandingQuery.data ? <TenantLandingView landing={mockLandingQuery.data} /> : null;
}
