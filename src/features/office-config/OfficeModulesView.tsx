"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useDisableOfficeModule,
  useEnableOfficeModule,
  useOfficeModules,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  AccessDenied,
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
import type { OfficeModuleKey, OfficeModuleStateDto } from "@/contracts";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import {
  formatModuleEnabledMeta,
  getEnabledDependents,
  getModulesPageDescription,
  getReservedModuleCatalog,
  groupModulesByGrant,
  getMissingDependencies,
  getOfficeModuleCatalog,
  type OfficeModuleCatalogEntry,
} from "./office-modules-helpers";
import styles from "./OfficeModulesView.module.css";

interface OfficeModulesViewProps {
  readonly tenantId?: string | null;
  readonly officeId: string;
}

export function OfficeModulesView({ tenantId, officeId }: OfficeModulesViewProps) {
  const t = useTerms();
  const { moduleLabels } = useEffectiveLabels();
  const resolvedTenantId = tenantId ?? "";
  const { confirmDialog, showToast } = useUiFeedback();
  const [actionError, setActionError] = useState<string | null>(null);

  const officeScope = useMemo(
    () => ({ type: "office" as const, tenantId: resolvedTenantId, officeId }),
    [resolvedTenantId, officeId]
  );

  const canRead = useCan("office.module.read", officeScope).allowed;
  const canEnable = useCan("office.module.enable", officeScope).allowed;
  const canDisable = useCan("office.module.disable", officeScope).allowed;

  const modulesQuery = useOfficeModules(resolvedTenantId, officeId);
  const enableMutation = useEnableOfficeModule(resolvedTenantId, officeId);
  const disableMutation = useDisableOfficeModule(resolvedTenantId, officeId);

  const catalog = useMemo(() => getOfficeModuleCatalog(t, moduleLabels), [t, moduleLabels]);
  const reservedCatalog = useMemo(() => getReservedModuleCatalog(t), [t]);
  const nameByKey = useMemo(() => {
    const map = new Map<OfficeModuleKey, string>();
    for (const entry of catalog) {
      map.set(entry.moduleKey, entry.name);
    }
    return map;
  }, [catalog]);
  const allowModuleToggle = modulesQuery.data?.allowModuleToggle ?? true;
  const enabledByKey = useMemo(() => {
    const map = new Map<OfficeModuleKey, OfficeModuleStateDto>();
    for (const mod of modulesQuery.data?.modules ?? []) {
      if (mod.enabled) map.set(mod.moduleKey, mod);
    }
    return map;
  }, [modulesQuery.data]);
  const enabledKeys = useMemo(() => new Set<OfficeModuleKey>(enabledByKey.keys()), [enabledByKey]);
  const groups = useMemo(
    () => groupModulesByGrant(catalog, modulesQuery.data?.modules ?? []),
    [catalog, modulesQuery.data]
  );

  const isMutating = enableMutation.isPending || disableMutation.isPending;

  /** The tenant's toggle flag or the office's grants changed after the page loaded: reload them. */
  function refreshIfPlanChanged(err: unknown) {
    if (
      isApiError(err) &&
      (err.code === "MODULE_TOGGLE_DISABLED" || err.code === "MODULE_NOT_GRANTED")
    ) {
      void modulesQuery.refetch();
    }
  }

  async function runEnable(entry: OfficeModuleCatalogEntry) {
    setActionError(null);
    try {
      await enableMutation.mutateAsync(entry.moduleKey);
      showToast(`Enabled ${entry.name} for this ${t.office}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : `Failed to enable ${entry.name}`;
      refreshIfPlanChanged(err);
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function runDisable(entry: OfficeModuleCatalogEntry) {
    setActionError(null);
    try {
      await disableMutation.mutateAsync(entry.moduleKey);
      showToast(`Disabled ${entry.name} for this ${t.office}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : `Failed to disable ${entry.name}`;
      refreshIfPlanChanged(err);
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  function handleToggle(entry: OfficeModuleCatalogEntry, nextChecked: boolean) {
    // The plan manages the modules: no request is sent when the tenant may not toggle.
    if (!allowModuleToggle) return;
    if (nextChecked) {
      if (!canEnable) return;
      const missing = getMissingDependencies(entry.moduleKey, enabledKeys);
      if (missing.length > 0) {
        const missingNames = missing.map((key) => nameByKey.get(key) ?? key).join(", ");
        const msg = `Enable ${missingNames} before enabling ${entry.name}.`;
        setActionError(msg);
        showToast(msg, "danger");
        return;
      }
      void runEnable(entry);
      return;
    }

    if (!canDisable) return;
    const dependents = getEnabledDependents(entry.moduleKey, enabledKeys);
    if (dependents.length > 0) {
      const dependentNames = dependents.map((key) => nameByKey.get(key) ?? key).join(", ");
      const msg = `Disable ${dependentNames} before disabling ${entry.name}.`;
      setActionError(msg);
      showToast(msg, "danger");
      return;
    }
    const isLastEnabled = enabledByKey.size <= 1 && enabledByKey.has(entry.moduleKey);
    const lastWarning = isLastEnabled
      ? ` This is the last enabled module for this ${t.office}.`
      : "";

    confirmDialog({
      title: `Turn off ${entry.name}?`,
      message: `${entry.disableImpact}${lastWarning}`,
      confirmText: `Turn off ${entry.name}`,
      doNotAskAgainKey: `office-module-disable-${entry.moduleKey}`,
      onConfirm: () => {
        void runDisable(entry);
      },
    });
  }

  const header = (
    <PageHeader
      title={`${t.Office} Modules`}
      description={getModulesPageDescription(t, allowModuleToggle)}
    />
  );

  if (!canRead) {
    if (modulesQuery.data && !modulesQuery.data.allowModuleToggle) {
    return <AccessDenied reason="not-entitled" />;
  }

  return (
      <Stack direction="vertical" gap="5">
        {header}
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view modules for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (modulesQuery.data && !modulesQuery.data.allowModuleToggle) {
    return <AccessDenied reason="not-entitled" />;
  }

  return (
    <Stack direction="vertical" gap="5">
      {header}

      {modulesQuery.data && !allowModuleToggle ? (
        <Alert variant="info" title="Your Qrew plan manages these modules" />
      ) : null}

      {allowModuleToggle && !canEnable && !canDisable ? (
        <Alert
          variant="info"
          title="Read-only access"
          description={`You can view which modules are active for this ${t.office}, but you do not have permission to turn modules on or off.`}
        />
      ) : null}

      {actionError ? (
        <Alert variant="danger" title="Unable to update module" description={actionError} />
      ) : null}

      {modulesQuery.isLoading ? (
        <Skeleton height="160px" />
      ) : modulesQuery.isError ? (
        <Alert
          variant="danger"
          title={
            isApiError(modulesQuery.error) && modulesQuery.error.status === 403
              ? "Access denied"
              : "Unable to load modules"
          }
          description={
            isApiError(modulesQuery.error)
              ? modulesQuery.error.message
              : `An unexpected error occurred while loading ${t.office} modules.`
          }
          action={
            isApiError(modulesQuery.error) && modulesQuery.error.status === 403 ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void modulesQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      ) : (
        <>
          <Section title="Available Modules">
            {groups.granted.length === 0 ? (
              <EmptyState
                title="No modules in your plan yet"
                description={`No configurable modules are included in your plan for this ${t.office}.`}
              />
            ) : (
              <div className={styles.moduleList}>
                {groups.granted.map((entry) => {
                  const activeDto = enabledByKey.get(entry.moduleKey);
                  const isEnabled = Boolean(activeDto);
                  const switchDisabled =
                    isMutating || !allowModuleToggle || (isEnabled ? !canDisable : !canEnable);

                  return (
                    <div
                      key={entry.moduleKey}
                      className={styles.moduleRow}
                      data-testid={`office-module-row-${entry.moduleKey}`}
                    >
                      <div className={styles.moduleInfo}>
                        <div className={styles.moduleTitleRow}>
                          <span className={styles.moduleName}>{entry.name}</span>
                          <Badge variant={isEnabled ? "success" : "neutral"}>
                            {isEnabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </div>
                        <p className={styles.moduleDescription}>
                          {entry.description}
                          {entry.dependsOn.length > 0
                            ? ` Requires ${entry.dependsOn.map((dep) => nameByKey.get(dep) ?? dep).join(", ")}.`
                            : ""}
                        </p>
                        {activeDto ? (
                          <p className={styles.moduleMeta}>{formatModuleEnabledMeta(activeDto)}</p>
                        ) : (
                          <p className={styles.moduleMeta}>
                            {`Disabled — ${entry.name} routes and navigation are hidden for this ${t.office}.`}
                          </p>
                        )}
                      </div>

                      <div className={styles.moduleControl}>
                        <Switch
                          checked={isEnabled}
                          disabled={switchDisabled}
                          ariaLabel={`Toggle ${entry.name}`}
                          onCheckedChange={(checked) => handleToggle(entry, checked)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Section>

          {groups.notGranted.length > 0 ? (
            <Section title="Not in your plan">
              <div className={styles.moduleList}>
                {groups.notGranted.map((entry) => (
                  <div
                    key={entry.moduleKey}
                    className={`${styles.moduleRow} ${styles.moduleRowMuted}`}
                    data-testid={`office-module-row-${entry.moduleKey}`}
                  >
                    <div className={styles.moduleInfo}>
                      <div className={styles.moduleTitleRow}>
                        <span className={styles.moduleName}>{entry.name}</span>
                        <Badge variant="neutral">Not in your plan</Badge>
                      </div>
                      <p className={styles.moduleDescription}>{entry.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          ) : null}

          <Section title="Coming later">
            <div className={styles.moduleList}>
              {reservedCatalog.map((entry) => (
                <div
                  key={entry.moduleKey}
                  className={`${styles.moduleRow} ${styles.moduleRowMuted}`}
                  data-testid={`office-module-reserved-${entry.moduleKey}`}
                >
                  <div className={styles.moduleInfo}>
                    <div className={styles.moduleTitleRow}>
                      <span className={styles.moduleName}>{entry.name}</span>
                      <Badge variant="neutral">Coming later</Badge>
                    </div>
                    <p className={styles.moduleDescription}>{entry.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </Section>
        </>
      )}
    </Stack>
  );
}
