"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueries } from "@tanstack/react-query";
import { api, isApiError, queryKeys, useAccountTenants, useMe } from "@/api";
import { Alert, Badge, Button, PageHeader, Skeleton, Stack } from "@/components/ui";
import type { TenantWithRoleDto } from "@/contracts";
import {
  filterActiveMemberships,
  readViewModePreference,
  writeViewModePreference,
  type LandingViewMode,
} from "@/lib/landing";
import { routes } from "@/lib/routes";
import { isUnauthorizedError, resolveMockLocal2FA } from "./account-helpers";
import styles from "./AccountHub.module.css";
import { AccountOfficesSection, type TenantOfficeQueryState } from "./AccountOfficesSection";
import { AccountOrganizationsSection } from "./AccountOrganizationsSection";
import { MonitoringModalContent } from "./MonitoringModalContent";

function subscribeNoop() {
  return () => {};
}

export function AccountHubView() {
  const router = useRouter();
  const meQuery = useMe();
  const tenantsQuery = useAccountTenants();

  const [viewModeOverride, setViewModeOverride] = useState<LandingViewMode | null>(null);
  const [monitoringTarget, setMonitoringTarget] = useState<TenantWithRoleDto | null>(null);

  const persistedViewMode = useSyncExternalStore(
    subscribeNoop,
    readViewModePreference,
    () => "cards" as const,
  );
  const viewMode = viewModeOverride ?? persistedViewMode;

  const handleViewModeChange = (nextMode: LandingViewMode) => {
    setViewModeOverride(nextMode);
    writeViewModePreference(nextMode);
  };

  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (isUnauthorizedError(meQuery.error) || isUnauthorizedError(tenantsQuery.error)) {
      router.replace(routes.signIn());
    }
  }, [meQuery.error, tenantsQuery.error, router]);

  const organizations = useMemo<TenantWithRoleDto[]>(
    () => filterActiveMemberships(tenantsQuery.data ?? []),
    [tenantsQuery.data],
  );

  const officeQueries = useQueries({
    queries: organizations.map((org) => ({
      queryKey: queryKeys.tenant.offices.mine(org.id),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.tenant.workspace.listMyOffices(org.id, signal),
      enabled: Boolean(org.id),
    })),
  });

  const officeStates = useMemo<TenantOfficeQueryState[]>(
    () =>
      organizations.map((org, idx) => {
        const query = officeQueries[idx];
        return {
          tenantId: org.id,
          data: query?.data,
          isPending: query?.isPending ?? false,
          isFetching: query?.isFetching ?? false,
          error: query?.error ?? null,
          refetch: () => {
            void query?.refetch();
          },
        };
      }),
    [organizations, officeQueries],
  );

  const user = meQuery.data?.user ?? null;
  const local2FA = hydrated ? resolveMockLocal2FA(user?.email) : false;
  const is2FAEnabled = Boolean(user?.mfaEnabled) || local2FA;

  const isRedirectingAuth =
    isUnauthorizedError(meQuery.error) || isUnauthorizedError(tenantsQuery.error);

  if (isRedirectingAuth) {
    return (
      <Stack gap="4" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Redirecting to sign in…</span>
        <Skeleton width="35%" height="var(--space-8)" />
        <Skeleton variant="rect" height="var(--space-16)" />
      </Stack>
    );
  }

  const identityDescription = meQuery.isPending ? (
    <div className={styles.identityStrip} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading account identity…</span>
      <Skeleton width="35%" />
    </div>
  ) : meQuery.error ? null : (
    <div className={styles.identityStrip}>
      <span className={styles.mutedText}>Signed in as</span>
      <strong className={styles.identityName}>{user?.name ?? "Account Holder"}</strong>
      <Badge variant="info">Qrew Account</Badge>
      <span className={styles.mutedText} aria-hidden="true">
        ·
      </span>
      <span className={styles.mutedText}>2FA:</span>
      <Badge variant={is2FAEnabled ? "success" : "neutral"}>
        {is2FAEnabled ? "On" : "Off"}
      </Badge>
    </div>
  );

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title="Account Hub"
        description={identityDescription ?? undefined}
      />

      {meQuery.error ? (
        isApiError(meQuery.error) && meQuery.error.isForbidden ? (
          <Alert
            variant="warning"
            title="Account profile access restricted"
            description={meQuery.error.message}
          />
        ) : (
          <Alert
            variant="danger"
            title="Couldn't load account identity"
            description={meQuery.error.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void meQuery.refetch()}
                loading={meQuery.isFetching}
              >
                Retry
              </Button>
            }
          />
        )
      ) : null}

      <AccountOrganizationsSection
        tenants={organizations}
        viewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        isLoading={tenantsQuery.isPending}
        isFetching={tenantsQuery.isFetching}
        error={tenantsQuery.error}
        onRetry={() => void tenantsQuery.refetch()}
        onOpenMonitoring={setMonitoringTarget}
      />

      <AccountOfficesSection
        tenants={organizations}
        tenantsLoading={tenantsQuery.isPending}
        tenantsError={tenantsQuery.error}
        tenantsFetching={tenantsQuery.isFetching}
        onRetryTenants={() => void tenantsQuery.refetch()}
        officeStates={officeStates}
        viewMode={viewMode}
      />

      <MonitoringModalContent
        open={Boolean(monitoringTarget)}
        tenantId={monitoringTarget?.id ?? ""}
        tenantName={monitoringTarget?.name}
        onClose={() => setMonitoringTarget(null)}
      />
    </Stack>
  );
}
