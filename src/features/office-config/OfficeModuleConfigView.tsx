"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCommerceOfficeSettings,
  useOfficeModuleConfig,
  useUpdateOfficeModuleConfig,
  type ModuleConfigContextMode,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, PageHeader, Skeleton, Stack } from "@/components/ui";
import {
  CURRENCY_MINOR_UNITS,
  type OfficeModuleConfigDto,
  type OfficeModuleKey,
} from "@/contracts";
import { parseMajorInput } from "@/lib/money";
import {
  getModuleCustomFieldEntities,
  getModuleLabelEntry,
  MODULE_STATUS_VIEW_BY_KEY,
} from "@/lib/module-labels";
import { routes } from "@/lib/routes";
import type { OfficeSlug, TenantSlug } from "@/lib/slugs";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import {
  buildConfigPayload,
  buildDraftFromConfig,
  diffModuleConfig,
  mapModuleConfigApiError,
  type ModuleConfigDiffItem,
  type ModuleConfigFormDraft,
} from "./module-config-helpers";
import { ModuleConfigSections } from "./ModuleConfigSections";
import { ModuleCustomFieldsSection } from "./ModuleCustomFieldsSection";
import styles from "./OfficeModuleConfigView.module.css";

interface OfficeModuleConfigViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly moduleKey: OfficeModuleKey;
  readonly context?: ModuleConfigContextMode;
  readonly headerPrefix?: React.ReactNode;
  /**
   * `settings` (default) is the module's labels and settings page; `statuses` is its Status
   * page, which edits only the status names. In the platform context there is no separate
   * Status page, so the status names show on the settings page.
   */
  readonly page?: "settings" | "statuses";
  readonly tenantSlug?: TenantSlug;
  readonly officeSlug?: OfficeSlug;
}

export function OfficeModuleConfigView({
  tenantId,
  officeId,
  moduleKey,
  context = "office",
  headerPrefix,
  page = "settings",
  tenantSlug,
  officeSlug,
}: OfficeModuleConfigViewProps) {
  const t = useTerms();
  const { moduleLabels } = useEffectiveLabels();
  const { showToast } = useUiFeedback();

  const scope = useMemo(
    () =>
      context === "platform"
        ? ({ type: "platform" } as const)
        : ({ type: "office" as const, tenantId, officeId }),
    [context, tenantId, officeId]
  );

  const canRead = useCan(
    context === "platform" ? "platform.office.module.read" : "office.settings.update",
    scope
  ).allowed;
  const canUpdate = useCan(
    context === "platform" ? "platform.office.module.update" : "office.settings.update",
    scope
  ).allowed;

  const configQuery = useOfficeModuleConfig(tenantId, officeId, moduleKey, context, {
    enabled: canRead,
  });
  const settingsQuery = useCommerceOfficeSettings(
    context === "office" && moduleKey === "orders" ? tenantId : "",
    context === "office" && moduleKey === "orders" ? officeId : ""
  );
  const updateMutation = useUpdateOfficeModuleConfig(tenantId, officeId, moduleKey, context);

  const currencyCode = settingsQuery.data?.currency ?? "USD";
  const currencyExponent =
    CURRENCY_MINOR_UNITS[currencyCode as keyof typeof CURRENCY_MINOR_UNITS] ?? 2;

  const [draftState, setDraftState] = useState<{
    version: number;
    draft: ModuleConfigFormDraft;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflictDiffs, setConflictDiffs] = useState<ModuleConfigDiffItem[] | null>(null);

  const serverConfig = configQuery.data;
  const baselineDraft = useMemo(
    () => (serverConfig ? buildDraftFromConfig(serverConfig, currencyExponent) : null),
    [serverConfig, currencyExponent]
  );

  const activeDraft =
    draftState && serverConfig && draftState.version === serverConfig.version
      ? draftState.draft
      : baselineDraft;

  const isDirty = Boolean(
    activeDraft &&
      baselineDraft &&
      JSON.stringify(activeDraft) !== JSON.stringify(baselineDraft)
  );

  const rawConfigLabels =
    serverConfig?.config.labels &&
    typeof serverConfig.config.labels === "object" &&
    !Array.isArray(serverConfig.config.labels)
      ? (serverConfig.config.labels as Record<string, string>)
      : undefined;

  const resolvedLabelEntry = getModuleLabelEntry(
    rawConfigLabels ? { [moduleKey]: rawConfigLabels } : moduleLabels,
    moduleKey
  );
  const effectiveNavLabel = resolvedLabelEntry.nav;
  const effectiveSingular = resolvedLabelEntry.singular;
  const customFieldEntities = getModuleCustomFieldEntities(moduleKey);

  const isStatusPage = page === "statuses";
  const hasStatusNames = moduleKey in MODULE_STATUS_VIEW_BY_KEY;
  const statusPageHref =
    hasStatusNames && !isStatusPage && context === "office" && tenantSlug && officeSlug
      ? routes.officeConfig(tenantSlug, officeSlug, MODULE_STATUS_VIEW_BY_KEY[moduleKey]!)
      : null;

  const pageHeader = (
    <PageHeader
      title={isStatusPage ? `${effectiveSingular} Statuses` : `${effectiveNavLabel} Configuration`}
      description={
        isStatusPage
          ? `Name the statuses a ${effectiveSingular.toLowerCase()} moves through in this ${t.office}.`
          : context === "platform"
          ? `Configure labels, defaults, and fields for ${effectiveNavLabel.toLowerCase()} in this ${t.office}.`
          : `Customize labels, defaults, and fields for ${effectiveNavLabel.toLowerCase()} in this ${t.office}.`
      }
    />
  );

  if (!canRead) {
    return (
      <Stack gap="5" className={styles.page}>
        {headerPrefix}
        {pageHeader}
        <Alert
          variant="danger"
          title="Access denied"
          description={`You do not have permission to view ${effectiveNavLabel} configuration for this ${t.office}.`}
        />
      </Stack>
    );
  }

  if (configQuery.isLoading || !serverConfig || !activeDraft) {
    if (configQuery.isError) {
      const err = configQuery.error;
      const isForbidden = isApiError(err) && err.status === 403;
      return (
        <Stack gap="5" className={styles.page}>
          {headerPrefix}
          {pageHeader}
          <Alert
            variant={isForbidden ? "warning" : "danger"}
            title={isForbidden ? "Access denied" : "Unable to load module configuration"}
            description={
              isApiError(err)
                ? err.message
                : "An unexpected error occurred while loading module configuration."
            }
            action={
              isForbidden ? undefined : (
                <Button size="sm" variant="secondary" onClick={() => void configQuery.refetch()}>
                  Retry
                </Button>
              )
            }
          />
        </Stack>
      );
    }

    return (
      <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
        {headerPrefix}
        {pageHeader}
        <Skeleton height="180px" />
        <Skeleton height="140px" />
      </Stack>
    );
  }

  function updateDraft(patch: Partial<ModuleConfigFormDraft>) {
    if (!serverConfig || !activeDraft) return;
    setDraftState({
      version: serverConfig.version,
      draft: { ...activeDraft, ...patch },
    });
    setFormError(null);
    setFieldErrors({});
  }

  function handleReset() {
    setDraftState(null);
    setFormError(null);
    setFieldErrors({});
    setConflictDiffs(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!serverConfig || !activeDraft || !canUpdate || updateMutation.isPending) return;
    setFormError(null);
    setFieldErrors({});
    setConflictDiffs(null);

    const nextFieldErrors: Record<string, string> = {};
    let deliveryFeeMinor: number | undefined;
    let lowStockThreshold: number | undefined;

    if (moduleKey === "orders") {
      const parsedFee = parseMajorInput(activeDraft.defaultDeliveryFeeInput, currencyCode);
      if (!parsedFee.ok || parsedFee.minor < 0) {
        nextFieldErrors["config.defaultDeliveryFeeMinor"] = parsedFee.ok
          ? "Enter a valid non-negative delivery fee"
          : parsedFee.message;
      } else {
        deliveryFeeMinor = parsedFee.minor;
      }
    } else if (moduleKey === "inventory") {
      const parsedThreshold = Number(activeDraft.defaultLowStockThreshold.trim());
      if (
        !Number.isInteger(parsedThreshold) ||
        parsedThreshold < 0 ||
        parsedThreshold > 1_000_000
      ) {
        nextFieldErrors["config.defaultLowStockThreshold"] =
          "Enter a whole number between 0 and 1,000,000";
      } else {
        lowStockThreshold = parsedThreshold;
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    const snapshotAtSubmit: OfficeModuleConfigDto = serverConfig;

    try {
      const updated = await updateMutation.mutateAsync({
        expectedVersion: serverConfig.version,
        config: buildConfigPayload(moduleKey, activeDraft, {
          deliveryFeeMinor,
          lowStockThreshold,
        }),
      });
      setDraftState({
        version: updated.version,
        draft: buildDraftFromConfig(updated, currencyExponent),
      });
      showToast(`Saved ${effectiveNavLabel} configuration`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await configQuery.refetch();
        if (refetched.data) {
          setConflictDiffs(diffModuleConfig(snapshotAtSubmit, refetched.data));
          setDraftState({
            version: refetched.data.version,
            draft: buildDraftFromConfig(refetched.data, currencyExponent),
          });
        }
        setFormError(
          err.message ||
            "Another session updated this module configuration. Reloaded the latest values."
        );
        return;
      }

      const mapped = mapModuleConfigApiError(err, "Failed to save module configuration.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Stack gap="5" className={styles.page}>
      {headerPrefix}
      {pageHeader}

      {!canUpdate ? (
        <Alert
          variant="info"
          title="Read-only access"
          description={`You can view configuration for ${effectiveNavLabel}, but you do not have permission to edit it.`}
        />
      ) : null}

      {formError ? (
        <Alert
          variant={conflictDiffs ? "warning" : "danger"}
          title={conflictDiffs ? "Configuration changed in another session" : "Unable to save"}
          description={
            conflictDiffs && conflictDiffs.length > 0
              ? `${formError} Changed on server: ${conflictDiffs
                  .map((item) => `${item.field} (${item.serverValue})`)
                  .join(", ")}.`
              : formError
          }
        />
      ) : null}

      <form onSubmit={(e) => void handleSave(e)}>
        <Stack gap="5">
          <ModuleConfigSections
            moduleKey={moduleKey}
            page={page}
            context={context}
            currencyCode={currencyCode}
            draft={activeDraft}
            disabled={!canUpdate || updateMutation.isPending}
            fieldErrors={fieldErrors}
            statusPageHref={statusPageHref}
            effectiveSingular={effectiveSingular}
            onChange={updateDraft}
          />

          {canUpdate ? (
            <div className={styles.saveBar}>
              <span className={styles.saveMeta}>
                {isDirty
                  ? `Unsaved changes (version ${serverConfig.version})`
                  : serverConfig.version === 0
                    ? "Using defaults · Version 0"
                    : `Up to date · Version ${serverConfig.version}`}
              </span>
              <div className={styles.saveActions}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!isDirty || updateMutation.isPending}
                  onClick={handleReset}
                >
                  Reset
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!isDirty || updateMutation.isPending}
                  loading={updateMutation.isPending}
                >
                  Save Changes
                </Button>
              </div>
            </div>
          ) : null}
        </Stack>
      </form>

      {customFieldEntities.length > 0 && !isStatusPage ? (
        <ModuleCustomFieldsSection
          tenantId={tenantId}
          officeId={officeId}
          entities={customFieldEntities}
          context={context}
          singularLabel={effectiveSingular}
        />
      ) : null}
    </Stack>
  );
}
