"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useQueries } from "@tanstack/react-query";
import { API_MODE, api, isApiError, queryKeys, useAccountTenants, useMe } from "@/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Grid,
  PageHeader,
  QrewIcon,
  Skeleton,
  Stack,
  StatCard,
} from "@/components/ui";
import type { OfficeWithRoleDto, TenantWithRoleDto } from "@/contracts";
import {
  filterActiveAccountOffices,
  filterActiveMemberships,
  readViewModePreference,
  writeViewModePreference,
  type LandingViewMode,
} from "@/lib/landing";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import {
  computeAccountSummary,
  filterAccountTenants,
  isUnauthorizedError,
  resolveMockLocal2FA,
} from "./account-helpers";
import styles from "./AccountHub.module.css";
import { AccountOrganizationsSection } from "./AccountOrganizationsSection";
import { CreateTenantForm, CreateTenantModal } from "./CreateTenantForm";
import { MonitoringModalContent } from "./MonitoringModalContent";

const INLINE_CREATE_FORM_ID = "account-hub-inline-create-form";

function subscribeNoop() {
  return () => {};
}

export function AccountHubView({ view = "hub" }: { view?: string }) {
  const router = useRouter();
  const t = useTerms();
  const meQuery = useMe();
  const tenantsQuery = useAccountTenants();

  const isTenantsView = view === "tenants";
  const canCreateTenant = API_MODE !== "http";
  const [orgSearch, setOrgSearch] = useState("");
  const [viewModeOverride, setViewModeOverride] = useState<LandingViewMode | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalKey, setCreateModalKey] = useState(0);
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
  const activeOffices = useMemo<OfficeWithRoleDto[]>(
    () => filterActiveAccountOffices(officeQueries.flatMap((q) => q.data ?? [])),
    [officeQueries],
  );
  const officesLoading = officeQueries.some((q) => q.isPending);
  const filteredOrganizations = useMemo(
    () => filterAccountTenants(organizations, orgSearch),
    [organizations, orgSearch],
  );
  const { totalCount, activeCount } = useMemo(
    () => computeAccountSummary(organizations),
    [organizations],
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

  const handleOpenCreateModal = () => {
    setCreateModalKey((k) => k + 1);
    setCreateModalOpen(true);
  };

  return (
    <Stack gap="5" className={styles.page}>
      <PageHeader
        title={isTenantsView ? `My ${t.Tenants}` : "Qrew Account Hub"}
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

      {!isTenantsView ? (
        <>
          {tenantsQuery.isPending ? (
            <Grid
              columns={{ base: 1, md: 3 }}
              gap="4"
              as="section"
              aria-label="Account summary metrics"
              role="status"
              aria-live="polite"
              aria-busy="true"
            >
              <span className="sr-only">Loading account summary…</span>
              {[0, 1, 2].map((idx) => (
                <Card key={idx} aria-hidden="true">
                  <CardContent>
                    <Stack gap="2">
                      <Skeleton width="45%" />
                      <Skeleton width="30%" height="var(--space-8)" />
                      <Skeleton width="75%" />
                    </Stack>
                  </CardContent>
                </Card>
              ))}
            </Grid>
          ) : (
            <Grid columns={{ base: 1, md: 3 }} gap="4" as="section" aria-label="Account summary metrics">
              <StatCard
                label="ORGANIZATIONS"
                value={totalCount}
                hint={`${t.Tenants} accessible from your universal ID`}
                icon={<QrewIcon name="building2" size={16} />}
              />
              <StatCard
                label={`QREW ACCOUNT ${t.Tenants.toUpperCase()}`}
                value={totalCount}
                hint="Organizations where you hold Qrew Account access"
                icon={<QrewIcon name="shield" size={16} />}
              />
              <StatCard
                label="ACTIVE SUB-PLATFORMS"
                value={activeCount}
                hint={`Isolated ${t.tenant} portals on /t/slug`}
                icon={<QrewIcon name="globe" size={16} />}
              />
            </Grid>
          )}

          <section className={canCreateTenant ? styles.hubGrid : undefined}>
            <AccountOrganizationsSection
              tenants={organizations}
              filteredTenants={filteredOrganizations}
              offices={activeOffices}
              officesLoading={officesLoading}
              viewMode={viewMode}
              onViewModeChange={handleViewModeChange}
              isLoading={tenantsQuery.isPending}
              isFetching={tenantsQuery.isFetching}
              error={tenantsQuery.error}
              onRetry={() => void tenantsQuery.refetch()}
              showToolbar={false}
              canCreateTenant={canCreateTenant}
              search={orgSearch}
              onSearchChange={setOrgSearch}
              onOpenCreate={handleOpenCreateModal}
              onOpenMonitoring={setMonitoringTarget}
            />

            {canCreateTenant ? (
              <Card>
                <CardHeader>
                  <div className={styles.panelHeading}>
                    <span className={styles.panelIcon} aria-hidden="true">
                      <QrewIcon name="plus" size={16} />
                    </span>
                    <CardTitle>Create {t.tenant}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <CreateTenantForm formId={INLINE_CREATE_FORM_ID} />
                </CardContent>
              </Card>
            ) : null}
          </section>
        </>
      ) : (
        <AccountOrganizationsSection
          tenants={organizations}
          filteredTenants={filteredOrganizations}
          offices={activeOffices}
          officesLoading={officesLoading}
          viewMode={viewMode}
          onViewModeChange={handleViewModeChange}
          isLoading={tenantsQuery.isPending}
          isFetching={tenantsQuery.isFetching}
          error={tenantsQuery.error}
          onRetry={() => void tenantsQuery.refetch()}
          showToolbar
          canCreateTenant={canCreateTenant}
          search={orgSearch}
          onSearchChange={setOrgSearch}
          onOpenCreate={handleOpenCreateModal}
          onOpenMonitoring={setMonitoringTarget}
        />
      )}

      {canCreateTenant ? (
        <CreateTenantModal
          key={createModalKey}
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
        />
      ) : null}

      <MonitoringModalContent
        open={Boolean(monitoringTarget)}
        tenantId={monitoringTarget?.id ?? ""}
        tenantName={monitoringTarget?.name}
        onClose={() => setMonitoringTarget(null)}
      />
    </Stack>
  );
}
