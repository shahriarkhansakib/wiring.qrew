"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useResetTenantThemePackage,
  useTenantThemePackage,
  useTenants,
  useUpdateTenantThemePackage,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { ThemeCustomizer } from "@/components/theme/ThemeCustomizer";
import { Alert, Button, Card, EmptyState, Skeleton, Stack } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { UpdateTenantThemePackageRequest } from "@/contracts";
import styles from "./SuperAdminThemeSettingsView.module.css";
import { ThemeFeatureAccessSection } from "./ThemeFeatureAccessSection";
import { ThemePackageControls } from "./ThemePackageControls";
import { ThemePresetBundleSection } from "./ThemePresetBundleSection";
import { useTerms, withArticle } from "@/lib/terms";

export function SuperAdminThemeSettingsView() {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const tenantsQuery = useTenants();
  const [selectedTenantId, setSelectedTenantId] = useState("");
  const [mutationError, setMutationError] = useState<string | null>(null);

  const tenants = useMemo(() => tenantsQuery.data?.items ?? [], [tenantsQuery.data]);
  const activeTenant = useMemo(
    () => tenants.find((t) => t.id === selectedTenantId) ?? tenants[0] ?? null,
    [tenants, selectedTenantId]
  );

  const tenantId = activeTenant?.id ?? "";
  const packageQuery = useTenantThemePackage(tenantId);
  const updateMutation = useUpdateTenantThemePackage(tenantId);
  const resetMutation = useResetTenantThemePackage(tenantId);

  const handleSave = async (body: UpdateTenantThemePackageRequest) => {
    setMutationError(null);
    try {
      await updateMutation.mutateAsync(body);
      showToast(`${activeTenant?.name ?? terms.Tenant}: Theme package saved.`, "success");
    } catch (err) {
      setMutationError(isApiError(err) ? err.message : "Failed to save theme package.");
    }
  };

  const handleReset = async () => {
    setMutationError(null);
    try {
      await resetMutation.mutateAsync();
      showToast(`${activeTenant?.name ?? terms.Tenant}: Theme package reset to defaults.`, "info");
    } catch (err) {
      setMutationError(isApiError(err) ? err.message : "Failed to reset theme package.");
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Theme Settings</h1>
        <p className={styles.subtitle}>
          Configure customer {terms.tenant} deliverable packages, presets, and Profile Appearance
          permissions (live Qrew workspaces always keep their own colors).
        </p>
      </div>

      {mutationError ? (
        <Alert variant="danger" title="Save failed" description={mutationError} />
      ) : null}

      {tenantsQuery.isPending ? (
        <Stack gap="4">
          <Skeleton height="var(--space-16)" />
          <Skeleton height="var(--space-16)" />
        </Stack>
      ) : tenantsQuery.isError && !tenantsQuery.data ? (
        isApiError(tenantsQuery.error) && tenantsQuery.error.isForbidden ? (
          <Alert
            variant="warning"
            title={`You don't have access to ${terms.tenants}`}
            description={`Configuring ${terms.tenant} theme packages needs platform access.`}
          />
        ) : (
          <Alert
            variant="danger"
            title={`Couldn't load ${terms.tenants}`}
            description={tenantsQuery.error.message}
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void tenantsQuery.refetch()}
                loading={tenantsQuery.isFetching}
              >
                Retry
              </Button>
            }
          />
        )
      ) : !activeTenant ? (
        <EmptyState
          icon={<QrewIcon name="palette" />}
          title={`No customer ${terms.tenants} found`}
          description={`Create ${withArticle(terms.tenant)} first to configure its deliverable theme package.`}
        />
      ) : packageQuery.isPending ? (
        <Stack gap="4">
          <Skeleton height="var(--space-16)" />
          <Skeleton height="var(--space-16)" />
        </Stack>
      ) : packageQuery.isError && !packageQuery.data ? (
        <Alert
          variant="danger"
          title="Couldn't load theme package"
          description={packageQuery.error.message}
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void packageQuery.refetch()}
              loading={packageQuery.isFetching}
            >
              Retry
            </Button>
          }
        />
      ) : packageQuery.data ? (
        <Stack gap="4">
          <ThemePackageControls
            tenants={tenants}
            activeTenant={activeTenant}
            pkg={packageQuery.data}
            saving={updateMutation.isPending || resetMutation.isPending}
            onSelectTenant={(id) => {
              setSelectedTenantId(id);
              setMutationError(null);
            }}
            onSave={handleSave}
            onReset={handleReset}
          />

          <ThemePresetBundleSection
            pkg={packageQuery.data}
            saving={updateMutation.isPending || resetMutation.isPending}
            onSave={handleSave}
          />

          <ThemeFeatureAccessSection
            key={`${tenantId}-${packageQuery.data.updatedAt}`}
            planKey={activeTenant.planKey ?? "Enterprise"}
            pkg={packageQuery.data}
            saving={updateMutation.isPending || resetMutation.isPending}
            onSave={handleSave}
          />

          <Card title="Custom Package Presets & Workspace Rules">
            <ThemeCustomizer
              key={tenantId}
              variant="page"
              scope="super-admin"
              targetScopeId={tenantId}
            />
          </Card>
        </Stack>
      ) : null}
    </div>
  );
}
