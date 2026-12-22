"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  API_MODE,
  isApiError,
  usePlatformTenantModules,
  useTenants,
  useUpdatePlatformTenantModules,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  PageHeader,
  Section,
  Skeleton,
  Stack,
  Switch,
  Tabs,
} from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { routes } from "@/lib/routes";
import { useTerms } from "@/lib/terms";
import {
  collectTransitiveDependents,
  collectTransitiveMissingDependencies,
  formatModuleRelationText,
  formatPlatformModuleApiError,
  getPlatformModuleCatalog,
  type PlatformModuleCatalogItem,
} from "./platform-module-catalog";
import { PlatformTenantDomainsTab } from "./PlatformTenantDomainsTab";
import { PlatformTenantLabelsSection } from "./PlatformTenantLabelsSection";
import { PlatformTenantPlanQuotaPanel } from "./PlatformTenantPlanQuotaPanel";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantConfigViewProps {
  readonly tenantSlug: string;
}

export function PlatformTenantConfigView({ tenantSlug }: PlatformTenantConfigViewProps) {
  const t = useTerms();
  const { confirmDialog, showToast } = useUiFeedback();
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"config" | "domains">("config");

  const canRead = useCan("platform.tenant.module.read", { type: "platform" }).allowed;
  const canUpdate = useCan("platform.tenant.module.update", { type: "platform" }).allowed;
  const canManageDomains = useCan("platform.tenant.manage", { type: "platform" }).allowed;

  const tenantsQuery = useTenants();
  const tenant = useMemo(
    () => (tenantsQuery.data?.items ?? []).find((item) => item.slug === tenantSlug),
    [tenantsQuery.data, tenantSlug]
  );

  const modulesQuery = usePlatformTenantModules(tenant?.id ?? "", {
    enabled: canRead && Boolean(tenant?.id),
  });
  const updateMutation = useUpdatePlatformTenantModules(tenant?.id ?? "");

  const catalog = useMemo(() => getPlatformModuleCatalog(t), [t]);
  const nameByKey = useMemo(() => {
    const map = new Map<OfficeModuleKey, string>();
    for (const item of catalog) {
      map.set(item.moduleKey, item.name);
    }
    return map;
  }, [catalog]);

  const grantedSet = useMemo(
    () => new Set<OfficeModuleKey>(modulesQuery.data?.granted ?? []),
    [modulesQuery.data]
  );

  const breadcrumbs = (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      <Link href={routes.platform("tenants")} className={styles.breadcrumbLink}>
        {`All ${t.Tenants}`}
      </Link>
      <span aria-hidden="true">/</span>
      <span>{tenant ? `${tenant.name} Config` : `${t.Tenant} Config`}</span>
    </nav>
  );

  const header = (
    <PageHeader
      title={tenant ? `${tenant.name} — ${t.Tenant} Config` : `${t.Tenant} Config`}
      description={`Manage granted modules for this ${t.tenant}.`}
    />
  );

  if (!canRead) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view module grants for this ${t.tenant}.`}
        />
      </Stack>
    );
  }

  if (tenantsQuery.isLoading || (Boolean(tenant) && modulesQuery.isLoading)) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        {breadcrumbs}
        {header}
        <Skeleton height="96px" />
        <Skeleton height="260px" />
      </Stack>
    );
  }

  if (tenantsQuery.isError) {
    const err = tenantsQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.tenant}`}
          description={isApiError(err) ? err.message : `Could not load ${t.tenant} details.`}
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void tenantsQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  if (!tenant) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <EmptyState
          variant="card"
          icon="building2"
          title={`${t.Tenant} not found`}
          description={`No ${t.tenant} matched "${tenantSlug}".`}
        />
      </Stack>
    );
  }

  if (modulesQuery.isError || !modulesQuery.data) {
    const err = modulesQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <Alert
          variant={isForbidden ? "warning" : "danger"}
          title={isForbidden ? "Access denied" : `Unable to load ${t.tenant} modules`}
          description={
            isApiError(err)
              ? err.message
              : `An unexpected error occurred while loading ${t.tenant} modules.`
          }
          action={
            isForbidden ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void modulesQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      </Stack>
    );
  }

  async function saveUpdate(
    payload: { granted: OfficeModuleKey[] },
    successMessage: string
  ) {
    if (!tenant) return;
    setActionError(null);
    try {
      await updateMutation.mutateAsync(payload);
      showToast(successMessage, "success");
    } catch (err) {
      const msg = formatPlatformModuleApiError(
        err,
        nameByKey,
        `Failed to update ${t.tenant} modules.`
      );
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  function handleToggleModule(item: PlatformModuleCatalogItem, nextChecked: boolean) {
    if (!canUpdate || updateMutation.isPending) return;

    if (nextChecked) {
      const missing = collectTransitiveMissingDependencies(item.moduleKey, grantedSet);
      if (missing.length > 0) {
        const missingNames = missing.map((k) => nameByKey.get(k) ?? k).join(", ");
        const nextGranted = [...new Set([...grantedSet, ...missing, item.moduleKey])];
        confirmDialog({
          title: `Grant ${item.name} with dependencies?`,
          message: `${item.name} requires ${missingNames}. Grant them together for ${tenant?.name}?`,
          confirmText: "Grant together",
          onConfirm: () => {
            void saveUpdate(
              { granted: nextGranted },
              `Granted ${item.name} and ${missingNames}`
            );
          },
        });
        return;
      }

      const nextGranted = [...new Set([...grantedSet, item.moduleKey])];
      void saveUpdate({ granted: nextGranted }, `Granted ${item.name}`);
      return;
    }

    const dependents = collectTransitiveDependents(item.moduleKey, grantedSet);
    const toRemove = new Set<OfficeModuleKey>([item.moduleKey, ...dependents]);
    const nextGranted = [...grantedSet].filter((k) => !toRemove.has(k));
    const depText =
      dependents.length > 0
        ? ` Also revokes dependent modules (${dependents.map((k) => nameByKey.get(k) ?? k).join(", ")}).`
        : "";

    confirmDialog({
      title: `Revoke ${item.name}?`,
      message: `Revoking ${item.name} removes it from this ${t.tenant} and from all of its ${t.offices}.${depText}`,
      confirmText: dependents.length > 0 ? "Revoke together" : `Revoke ${item.name}`,
      onConfirm: () => {
        void saveUpdate({ granted: nextGranted }, `Revoked ${item.name}`);
      },
    });
  }

  return (
    <Stack gap="5" className={styles.page}>
      {breadcrumbs}
      {header}

      {API_MODE !== "http" ? (
        <Tabs
          activeId={activeTab}
          onChange={(id) => setActiveTab(id === "domains" ? "domains" : "config")}
          ariaLabel={`${t.Tenant} configuration sections`}
          items={[
            { id: "config", label: "Configuration" },
            { id: "domains", label: "Domains & branding" },
          ]}
        />
      ) : null}

      {API_MODE !== "http" && activeTab === "domains" ? (
        <PlatformTenantDomainsTab
          tenantId={tenant.id}
          tenantName={tenant.name}
          canManage={canManageDomains}
        />
      ) : (
        <>
          {!canUpdate ? (
            <Alert
              variant="info"
              title="Read-only access"
              description={`You can view module grants for this ${t.tenant}, but you do not have permission to change them.`}
            />
          ) : null}

          {actionError ? (
            <Alert
              variant="danger"
              title="Unable to update module grants"
              description={actionError}
            />
          ) : null}

          <Section title={`${t.Tenant} Summary`}>
            <p className={styles.quotaText}>
              {`Plan: ${tenant.planKey} · ${tenant.officeCount} ${tenant.officeCount === 1 ? t.office : t.offices} · ${tenant.memberCount} ${tenant.memberCount === 1 ? t.member : t.members} · ${grantedSet.size} of ${catalog.length} modules granted (quotas are display-only).`}
            </p>
          </Section>

          {API_MODE !== "http" ? <PlatformTenantPlanQuotaPanel tenant={tenant} /> : null}
          <PlatformTenantLabelsSection tenantId={tenant.id} canUpdate={canUpdate} />

          <Section title="Module Grants">
            <Stack gap="3">
              {grantedSet.size === 0 ? (
                <Alert
                  variant="info"
                  title="No modules granted yet"
                  description={`This ${t.tenant} currently has no modules granted. Toggle modules below to grant access.`}
                />
              ) : null}

              <div className={styles.moduleList}>
                {catalog.map((item) => {
                  const isGranted = grantedSet.has(item.moduleKey);
                  const requiresText = formatModuleRelationText("Requires", item.dependsOn, nameByKey);
                  const requiredByText = formatModuleRelationText(
                    "Required by",
                    item.dependents,
                    nameByKey
                  );
                  return (
                    <div
                      key={item.moduleKey}
                      className={styles.moduleRow}
                      data-testid={`platform-tenant-module-${item.moduleKey}`}
                    >
                      <div className={styles.moduleInfo}>
                        <div className={styles.moduleTitleRow}>
                          <span className={styles.moduleName}>{item.name}</span>
                          <Badge variant={isGranted ? "success" : "neutral"}>
                            {isGranted ? "Granted" : "Not granted"}
                          </Badge>
                          <Badge variant="neutral">
                            {item.category === "admin" ? "Admin page" : "Feature"}
                          </Badge>
                        </div>
                        <p className={styles.moduleDescription}>{item.description}</p>
                        {requiresText ? <p className={styles.moduleMeta}>{requiresText}</p> : null}
                        {requiredByText ? (
                          <p className={styles.moduleMeta}>{requiredByText}</p>
                        ) : null}
                      </div>
                      <div className={styles.moduleControls}>
                        <Switch
                          checked={isGranted}
                          disabled={!canUpdate || updateMutation.isPending}
                          ariaLabel={`Grant ${item.name}`}
                          onCheckedChange={(checked) => handleToggleModule(item, checked)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Stack>
          </Section>
        </>
      )}
    </Stack>
  );
}
