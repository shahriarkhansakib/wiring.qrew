"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  isApiError,
  usePlatformOfficeModules,
  useTenantOffices,
  useTenants,
  useUpdatePlatformOfficeModules,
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
} from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import {
  collectTransitiveDependents,
  collectTransitiveMissingDependencies,
  formatModuleRelationText,
  formatPlatformModuleApiError,
  getPlatformModuleCatalog,
  type PlatformModuleCatalogItem,
} from "./platform-module-catalog";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformOfficeConfigViewProps {
  readonly tenantSlug: string;
  readonly officeSlug: string;
}

export function PlatformOfficeConfigView({
  tenantSlug,
  officeSlug,
}: PlatformOfficeConfigViewProps) {
  const t = useTerms();
  const { confirmDialog, showToast } = useUiFeedback();
  const [actionError, setActionError] = useState<string | null>(null);

  const canRead = useCan("platform.office.module.read", { type: "platform" }).allowed;
  const canUpdate = useCan("platform.office.module.update", { type: "platform" }).allowed;

  const tenantsQuery = useTenants();
  const tenant = useMemo(
    () => (tenantsQuery.data?.items ?? []).find((item) => item.slug === tenantSlug),
    [tenantsQuery.data, tenantSlug]
  );

  const tenantIds = useMemo(() => (tenant ? [tenant.id] : []), [tenant]);
  const officesByTenant = useTenantOffices(tenantIds);
  const officesQuery = tenant ? officesByTenant[tenant.id] : undefined;
  const office = useMemo(
    () => (officesQuery?.data?.items ?? []).find((item) => item.slug === officeSlug),
    [officesQuery?.data, officeSlug]
  );

  const modulesQuery = usePlatformOfficeModules(tenant?.id ?? "", office?.id ?? "", {
    enabled: canRead && Boolean(tenant?.id) && Boolean(office?.id),
  });
  const updateMutation = useUpdatePlatformOfficeModules(tenant?.id ?? "", office?.id ?? "");

  const catalog = useMemo(() => getPlatformModuleCatalog(t), [t]);
  const nameByKey = useMemo(() => {
    const map = new Map<OfficeModuleKey, string>();
    for (const item of catalog) {
      map.set(item.moduleKey, item.name);
    }
    return map;
  }, [catalog]);

  const tenantGrantedSet = useMemo(
    () => new Set<OfficeModuleKey>(modulesQuery.data?.tenantGranted ?? []),
    [modulesQuery.data]
  );
  const grantedSet = useMemo(
    () => new Set<OfficeModuleKey>(modulesQuery.data?.granted ?? []),
    [modulesQuery.data]
  );
  const enabledSet = useMemo(
    () => new Set<OfficeModuleKey>(modulesQuery.data?.enabled ?? []),
    [modulesQuery.data]
  );

  const tenantGrantedItems = useMemo(
    () => catalog.filter((item) => tenantGrantedSet.has(item.moduleKey)),
    [catalog, tenantGrantedSet]
  );

  const breadcrumbs = (
    <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
      <Link href={routes.platform("tenants")} className={styles.breadcrumbLink}>
        {`All ${t.Tenants}`}
      </Link>
      <span aria-hidden="true">/</span>
      <Link
        href={routes.platformTenantConfig(tenantSlug as TenantSlug)}
        className={styles.breadcrumbLink}
      >
        {tenant ? tenant.name : tenantSlug}
      </Link>
      <span aria-hidden="true">/</span>
      <span>{office ? `${office.name} Config` : `${t.Office} Config`}</span>
    </nav>
  );

  const header = (
    <PageHeader
      title={office ? `${office.name} — ${t.Office} Config` : `${t.Office} Config`}
      description={`Grant and enable modules for this ${t.office} within the ${t.tenant}'s granted set.`}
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
          description={`You do not have permission to view module grants for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (
    tenantsQuery.isLoading ||
    (Boolean(tenant) && officesQuery?.isPending) ||
    (Boolean(tenant) && Boolean(office) && modulesQuery.isLoading)
  ) {
    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        {breadcrumbs}
        {header}
        <Skeleton height="84px" />
        <Skeleton height="240px" />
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

  if (!tenant || !office) {
    return (
      <Stack gap="5" className={styles.page}>
        {breadcrumbs}
        {header}
        <EmptyState
          variant="card"
          icon="building2"
          title={`${t.Office} not found`}
          description={`No ${t.office} matched "${officeSlug}" under "${tenantSlug}".`}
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
          title={isForbidden ? "Access denied" : `Unable to load ${t.office} modules`}
          description={
            isApiError(err)
              ? err.message
              : `An unexpected error occurred while loading ${t.office} modules.`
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
    payload: { granted: OfficeModuleKey[]; enabled: OfficeModuleKey[] },
    successMessage: string
  ) {
    setActionError(null);
    try {
      await updateMutation.mutateAsync(payload);
      showToast(successMessage, "success");
    } catch (err) {
      const msg = formatPlatformModuleApiError(
        err,
        nameByKey,
        `Failed to update ${t.office} modules.`
      );
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  function handleToggleGrant(item: PlatformModuleCatalogItem, nextChecked: boolean) {
    if (!canUpdate || updateMutation.isPending) return;

    if (nextChecked) {
      const missing = collectTransitiveMissingDependencies(item.moduleKey, grantedSet);
      if (missing.length > 0) {
        const missingNames = missing.map((k) => nameByKey.get(k) ?? k).join(", ");
        const nextGranted = [...new Set([...grantedSet, ...missing, item.moduleKey])];
        confirmDialog({
          title: `Grant ${item.name} with dependencies?`,
          message: `${item.name} requires ${missingNames}. Grant them together for ${office?.name}? Nothing is enabled.`,
          confirmText: "Grant together",
          onConfirm: () => {
            void saveUpdate(
              { granted: nextGranted, enabled: [...enabledSet] },
              `Granted ${item.name} with ${missingNames}`
            );
          },
        });
        return;
      }

      const nextGranted = [...new Set([...grantedSet, item.moduleKey])];
      void saveUpdate({ granted: nextGranted, enabled: [...enabledSet] }, `Granted ${item.name}`);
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
      message: `Revoking ${item.name} disables it for ${office?.name}.${depText}`,
      confirmText: dependents.length > 0 ? "Revoke together" : `Revoke ${item.name}`,
      onConfirm: () => {
        const nextEnabled = [...enabledSet].filter((k) => !toRemove.has(k));
        void saveUpdate({ granted: nextGranted, enabled: nextEnabled }, `Revoked ${item.name}`);
      },
    });
  }

  function handleToggleEnabled(item: PlatformModuleCatalogItem, nextChecked: boolean) {
    if (!canUpdate || updateMutation.isPending || !grantedSet.has(item.moduleKey)) return;

    if (nextChecked) {
      const missing = collectTransitiveMissingDependencies(item.moduleKey, enabledSet);
      // A dependency that is not granted is left out, so the refusal names it.
      const addable = missing.filter((k) => grantedSet.has(k));
      const nextEnabled = [...new Set([...enabledSet, ...addable, item.moduleKey])];
      void saveUpdate({ granted: [...grantedSet], enabled: nextEnabled }, `Enabled ${item.name}`);
      return;
    }

    const dependents = collectTransitiveDependents(item.moduleKey, enabledSet);
    const toDisable = new Set<OfficeModuleKey>([item.moduleKey, ...dependents]);
    const nextEnabled = [...enabledSet].filter((k) => !toDisable.has(k));
    void saveUpdate({ granted: [...grantedSet], enabled: nextEnabled }, `Disabled ${item.name}`);
  }

  return (
    <Stack gap="5" className={styles.page}>
      {breadcrumbs}
      {header}

      {!canUpdate ? (
        <Alert
          variant="info"
          title="Read-only access"
          description={`You can view module grants for this ${t.office}, but you do not have permission to change them.`}
        />
      ) : null}

      {actionError ? (
        <Alert variant="danger" title="Unable to update module grants" description={actionError} />
      ) : null}

      <Section title={`${t.Office} Summary`}>
        <p className={styles.quotaText}>
          {`${tenant.name} · ${office.location || "Location not specified"} · ${office.staffCount} ${office.staffCount === 1 ? t.member : t.members} · ${grantedSet.size} of ${tenantGrantedItems.length} ${t.tenant}-granted modules assigned.`}
        </p>
      </Section>

      <Section title={`${t.Office} Module Grants`}>
        {tenantGrantedItems.length === 0 ? (
          <EmptyState
            variant="card"
            icon="layers"
            title={`No modules granted to ${tenant.name}`}
            description={`Grant modules at the ${t.tenant} level first before assigning them to this ${t.office}.`}
            action={
              <Link
                href={routes.platformTenantConfig(tenantSlug as TenantSlug)}
                className={styles.breadcrumbLink}
              >
                {`Open ${t.Tenant} Config`}
              </Link>
            }
          />
        ) : (
          <Stack gap="3">
            <p className={styles.quotaText}>
              {`Granted: the ${t.office} is entitled to the module. Granting does not switch it on.`}
            </p>
            <p className={styles.quotaText}>
              {`Enabled: the module's pages and actions are on for this ${t.office}. Enabled needs Granted.`}
            </p>
            <div className={styles.moduleList}>
              {tenantGrantedItems.map((item) => {
                const isGranted = grantedSet.has(item.moduleKey);
                const isEnabled = enabledSet.has(item.moduleKey);
                const requiresText = formatModuleRelationText("Requires", item.dependsOn, nameByKey);
                const requiredByText = formatModuleRelationText("Required by", item.dependents, nameByKey);
                return (
                  <div
                    key={item.moduleKey}
                    className={styles.moduleRow}
                    data-testid={`platform-office-module-${item.moduleKey}`}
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
                        {isGranted ? (
                          <Badge variant={isEnabled ? "success" : "neutral"}>
                            {isEnabled ? "Enabled" : "Disabled"}
                          </Badge>
                        ) : null}
                      </div>
                      <p className={styles.moduleDescription}>{item.description}</p>
                      {requiresText ? <p className={styles.moduleMeta}>{requiresText}</p> : null}
                      {requiredByText ? <p className={styles.moduleMeta}>{requiredByText}</p> : null}
                    </div>
                    <div className={styles.moduleControls}>
                      <div className={styles.controlGroup}>
                        <span className={styles.controlLabel}>Granted</span>
                        <Switch
                          checked={isGranted}
                          disabled={!canUpdate || updateMutation.isPending}
                          ariaLabel={`Grant ${item.name}`}
                          onCheckedChange={(checked) => handleToggleGrant(item, checked)}
                        />
                      </div>
                      <div className={styles.controlGroup}>
                        <span className={styles.controlLabel}>Enabled</span>
                        <Switch
                          checked={isEnabled}
                          disabled={!canUpdate || updateMutation.isPending || !isGranted}
                          ariaLabel={`Enable ${item.name}`}
                          onCheckedChange={(checked) => handleToggleEnabled(item, checked)}
                        />
                      </div>
                      {isGranted ? (
                        <Link
                          href={routes.platformOfficeModuleConfig(
                            tenantSlug as TenantSlug,
                            officeSlug as OfficeSlug,
                            item.moduleKey
                          )}
                          className={styles.breadcrumbLink}
                        >
                          Configure
                        </Link>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </Stack>
        )}
      </Section>
    </Stack>
  );
}
