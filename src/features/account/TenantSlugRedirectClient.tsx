"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { API_MODE, isApiError, useClientHost, useMyOffices, useTenantAccessContext, useTenantPortalSummary } from "@/api";
import {
  Alert,
  Button,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
  Stack,
} from "@/components/ui";
import { landingHref, resolveLanding } from "@/lib/landing";
import { routes } from "@/lib/routes";
import { asTenantSlug, isUnauthorizedError } from "./account-helpers";
import styles from "./AccountHub.module.css";
import { useTerms } from "@/lib/terms";

export function TenantSlugRedirectClient({ slug }: { slug: string }) {
  const terms = useTerms();
  const router = useRouter();
  const host = useClientHost();
  const summaryQuery = useTenantPortalSummary(slug);
  // A signed-in member who cannot open the overview goes to their office. Signed out, the
  // overview's own guard still sends the visitor to sign-in.
  const access = useTenantAccessContext(slug, { enabled: API_MODE === "http" });
  const offices = useMyOffices(API_MODE === "http" ? (access.data?.tenant.id ?? "") : "");
  const accessPending =
    API_MODE === "http" && (access.isPending || (Boolean(access.data) && offices.isPending));

  useEffect(() => {
    if (isUnauthorizedError(summaryQuery.error)) {
      // A client address has no universal sign-in; wait until we know which address this is.
      if (host.kind === "pending") return;
      router.replace(host.kind === "qrew" ? routes.signIn() : routes.tenantSignIn(slug));
      return;
    }
    if (summaryQuery.data && !accessPending) {
      if (access.data) {
        const target = landingHref(
          resolveLanding({
            entry: "tenant-portal",
            tenantSlug: summaryQuery.data.slug,
            accessContext: access.data,
            offices: offices.data ?? [],
          }),
        );
        router.replace(target);
        return;
      }
      router.replace(routes.tenant(asTenantSlug(summaryQuery.data.slug), "overview"));
    }
  }, [summaryQuery.data, summaryQuery.error, accessPending, access.data, offices.data, router, host.kind, slug]);

  if (summaryQuery.isPending) {
    return (
      <div className={styles.redirectShell}>
        <div className={styles.redirectInner}>
          <Card>
            <CardContent>
              <Stack gap="3" role="status" aria-live="polite" aria-busy="true">
                <span className="sr-only">Resolving sub-platform /t/{slug}…</span>
                <Skeleton width="55%" height="var(--space-6)" />
                <Skeleton width="80%" />
                <Skeleton width="40%" height="var(--control-h-sm)" />
              </Stack>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (summaryQuery.data) {
    return (
      <div className={styles.redirectShell}>
        <div className={styles.redirectInner}>
          <p className={styles.redirectStatusText}>
            Opening {summaryQuery.data.name} workspace...
          </p>
        </div>
      </div>
    );
  }

  if (summaryQuery.error) {
    if (isUnauthorizedError(summaryQuery.error)) {
      return null;
    }

    if (isApiError(summaryQuery.error) && (summaryQuery.error.isNotFound || summaryQuery.error.status === 422)) {
      return (
        <div className={styles.redirectShell}>
          <div className={styles.redirectInner}>
            <EmptyState
              variant="card"
              icon="building2"
              title={`Sub-platform "/t/${slug}" not found`}
              description={`This ${terms.tenant} slug does not exist or is invalid.`}
              action={
                host.kind === "qrew" ? (
                  <Link href={routes.account("hub")} className={styles.primaryLink}>
                    Return to Qrew Account Hub
                  </Link>
                ) : undefined
              }
            />
          </div>
        </div>
      );
    }

    if (isApiError(summaryQuery.error) && summaryQuery.error.isForbidden) {
      return (
        <div className={styles.redirectShell}>
          <div className={styles.redirectInner}>
            <Alert
              variant="warning"
              title="You don't have access to this workspace"
              description={summaryQuery.error.message}
            />
          </div>
        </div>
      );
    }

    return (
      <div className={styles.redirectShell}>
        <div className={styles.redirectInner}>
          <Alert
            variant="danger"
            title={`Couldn't resolve "/t/${slug}"`}
            description={summaryQuery.error.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void summaryQuery.refetch()}
                loading={summaryQuery.isFetching}
              >
                Retry
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return null;
}
