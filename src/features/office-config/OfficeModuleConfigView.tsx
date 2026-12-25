"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCommerceOfficeSettings,
  useOfficeModuleConfig,
  usePlatformOfficeCurrency,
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
import { getModuleCustomFieldEntities, getModuleLabelEntry } from "@/lib/module-labels";
import { useEffectiveLabels, useTerms } from "@/lib/terms";
import {
  buildConfigPayload,
  buildDraftFromConfig,
  diffModuleConfig,
  mapModuleConfigApiError,
  validateModuleConfigDraft,
  type ModuleConfigDiffItem,
  type ModuleConfigFormDraft,
} from "./module-config-helpers";
import { ModuleCustomFieldsSection } from "./ModuleCustomFieldsSection";
import { ExpenseCategoriesSection } from "./ExpenseCategoriesSection";
import { FileWorkflowConfigSection } from "./FileWorkflowConfigSection";
import { ModuleLabelsSection } from "./ModuleLabelsSection";
import { ModuleConfigSaveBar } from "./ModuleConfigSaveBar";
import { ModuleConfigTabs, type ModuleConfigTab } from "./ModuleConfigTabs";
import { ModuleSettingsSection } from "./ModuleSettingsSection";
import { ModuleStatusSection } from "./ModuleStatusSection";
import { OfficeRolesPermissionsView } from "./OfficeRolesPermissionsView";
import { PaymentMethodsSection } from "./PaymentMethodsSection";
import styles from "./OfficeModuleConfigView.module.css";

interface OfficeModuleConfigViewProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly moduleKey: OfficeModuleKey;
  readonly context?: ModuleConfigContextMode;
  readonly headerPrefix?: React.ReactNode;
  /** A further tab for setup that lives in another feature, such as invoice templates. */
  readonly setupTab?: { readonly label: string; readonly content: React.ReactNode };
}

export function OfficeModuleConfigView({
  tenantId,
  officeId,
  moduleKey,
  context = "office",
  headerPrefix,
  setupTab,
}: OfficeModuleConfigViewProps) {
  const t = useTerms();
  const { moduleLabels } = useEffectiveLabels();
  const { showToast } = useUiFeedback();

  const scope = useMemo(
    () => (context === "platform" ? ({ type: "platform" } as const) : ({ type: "office" as const, tenantId, officeId })),
    [context, tenantId, officeId]
  );

  const canReadSettings = useCan(context === "platform" ? "platform.office.module.read" : "office.settings.update", scope).allowed;
  const canReadExpenseCategories = useCan("office.expense_category.read", scope).allowed;
  const canRead = canReadSettings || (context === "office" && moduleKey === "expenses" && canReadExpenseCategories);
  const canUpdate = useCan(context === "platform" ? "platform.office.module.update" : "office.settings.update", scope).allowed;
  const canManageMethodsPerm = useCan("office.finance.payment_methods.manage", scope).allowed;
  const canReadLedgerPerm = useCan("office.finance.ledger.read", scope).allowed;
  // The platform mirrors the setup routes, gated by its own module keys instead of `office.*`.
  const platform = context === "platform";
  const canManagePaymentMethods = moduleKey === "finances" && (platform ? canUpdate : canManageMethodsPerm);
  const canReadPaymentMethods =
    moduleKey === "finances" &&
    (platform ? canReadSettings : canManageMethodsPerm || canReadLedgerPerm);
  const canConfigureFileStages = useCan("office.ops.file.stages.configure", scope).allowed;
  const hasStagesTab = moduleKey === "ops_files" && (platform ? canReadSettings : canConfigureFileStages);

  const configQuery = useOfficeModuleConfig(tenantId, officeId, moduleKey, context, { enabled: canReadSettings });
  const needsCurrency = moduleKey === "orders";
  const officeCurrencyQuery = useCommerceOfficeSettings(needsCurrency && context === "office" ? tenantId : "", needsCurrency && context === "office" ? officeId : "");
  const platformCurrencyQuery = usePlatformOfficeCurrency(needsCurrency && context === "platform" ? tenantId : "", needsCurrency && context === "platform" ? officeId : "", { enabled: needsCurrency && context === "platform" });
  const settingsQuery = context === "platform" ? platformCurrencyQuery : officeCurrencyQuery;
  const updateMutation = useUpdateOfficeModuleConfig(tenantId, officeId, moduleKey, context);

  const currencyCode = settingsQuery.data?.currency ?? null;
  const currencyExponent =
    currencyCode ? (CURRENCY_MINOR_UNITS[currencyCode as keyof typeof CURRENCY_MINOR_UNITS] ?? 2) : 2;

  const [draftState, setDraftState] = useState<{
    version: number;
    draft: ModuleConfigFormDraft;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<ModuleConfigTab>(
    moduleKey === "finances" && !canRead && canReadPaymentMethods
      ? "payment-methods"
      : moduleKey === "ops_files" && !canRead && hasStagesTab
        ? "stages"
        : "general"
  );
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

  const pageHeader = (
    <PageHeader
      title={`${effectiveNavLabel} Configuration`}
      description={
        context === "platform"
          ? `Configure labels, defaults, and fields for ${effectiveNavLabel.toLowerCase()} in this ${t.office}.`
          : `Customize labels, defaults, and fields for ${effectiveNavLabel.toLowerCase()} in this ${t.office}.`
      }
    />
  );

  if (!canRead && !canReadPaymentMethods && !hasStagesTab) {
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

  if (!canReadSettings && context === "office" && moduleKey === "expenses") {
    return (
      <Stack gap="5" className={styles.page}>
        {headerPrefix}
        {pageHeader}
        <ExpenseCategoriesSection tenantId={tenantId} officeId={officeId} />
      </Stack>
    );
  }

  const loadError = configQuery.isError
    ? { err: configQuery.error, title: "Unable to load module configuration", retry: () => void configQuery.refetch() }
    : needsCurrency && settingsQuery.isError
      ? { err: settingsQuery.error, title: `Unable to load ${t.office} currency`, retry: () => void settingsQuery.refetch() }
      : null;

  if (canRead && (loadError || configQuery.isLoading || !serverConfig || !activeDraft || (needsCurrency && settingsQuery.isPending))) {
    if (loadError) {
      const isForbidden = isApiError(loadError.err) && loadError.err.status === 403;
      return (
        <Stack gap="5" className={styles.page}>
          {headerPrefix}
          {pageHeader}
          <Alert
            variant={isForbidden ? "warning" : "danger"}
            title={isForbidden ? "Access denied" : loadError.title}
            description={isApiError(loadError.err) ? loadError.err.message : "An unexpected error occurred while loading module configuration."}
            action={isForbidden ? undefined : <Button size="sm" variant="secondary" onClick={loadError.retry}>Retry</Button>}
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

    const {
      fieldErrors: nextFieldErrors,
      deliveryFeeMinor,
      lowStockThreshold,
    } = validateModuleConfigDraft(moduleKey, activeDraft, currencyCode ?? "");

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
          lowStockThreshold, storedNumbering: serverConfig.config.numbering, platformBaseline: platform ? serverConfig : undefined,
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

  const hasStatusTab = moduleKey === "orders";
  const hasPaymentMethodsTab = canReadPaymentMethods;
  const extraTab =
    setupTab ??
    (platform && moduleKey === "roles"
      ? {
          label: "Roles",
          content: <OfficeRolesPermissionsView tenantId={tenantId} officeId={officeId} embedded />,
        }
      : undefined);

  return (
    <Stack gap="5" className={styles.page}>
      {headerPrefix}
      {pageHeader}

      {canRead && !canUpdate ? (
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

      <ModuleConfigTabs
        moduleName={effectiveNavLabel}
        activeTab={activeTab}
        onChange={setActiveTab}
        second={
          hasStatusTab
            ? { id: "status", label: "Status" }
            : hasStagesTab && canRead
              ? { id: "stages", label: "Stages & Workflow" }
              : hasPaymentMethodsTab && canRead
                ? { id: "payment-methods", label: "Payment methods" }
                : extraTab
                  ? { id: "setup", label: extraTab.label }
                  : undefined
        }
      />

      {extraTab && activeTab === "setup" ? (
        extraTab.content
      ) : hasStagesTab && (!canRead || activeTab === "stages") ? (
        <FileWorkflowConfigSection tenantId={tenantId} officeId={officeId} />
      ) : hasPaymentMethodsTab && (!canRead || activeTab === "payment-methods") ? (
        <PaymentMethodsSection
          tenantId={tenantId}
          officeId={officeId}
          canManage={canManagePaymentMethods}
        />
      ) : activeDraft && serverConfig ? (
        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="5">
            {!hasStatusTab || activeTab === "general" ? (
              <>
                <ModuleLabelsSection
                  moduleKey={moduleKey}
                  draft={activeDraft}
                  disabled={!canUpdate || updateMutation.isPending}
                  fieldErrors={fieldErrors}
                  onChange={updateDraft}
                />

                <ModuleSettingsSection
                  moduleKey={moduleKey}
                  currencyCode={currencyCode ?? ""}
                  draft={activeDraft}
                  disabled={!canUpdate || updateMutation.isPending}
                  fieldErrors={fieldErrors}
                  onChange={updateDraft}
                />
              </>
            ) : (
              <ModuleStatusSection
                moduleKey={moduleKey}
                draft={activeDraft}
                disabled={!canUpdate || updateMutation.isPending}
                fieldErrors={fieldErrors}
                onChange={updateDraft}
              />
            )}

            {canUpdate ? (
              <ModuleConfigSaveBar
                isDirty={isDirty}
                version={serverConfig.version}
                isPending={updateMutation.isPending}
                onReset={handleReset}
              />
            ) : null}
          </Stack>
        </form>
      ) : null}

      {customFieldEntities.length > 0 ? (
        <ModuleCustomFieldsSection tenantId={tenantId} officeId={officeId} entities={customFieldEntities} context={context} singularLabel={effectiveSingular} />
      ) : null}
      {moduleKey === "expenses" ? (
        <ExpenseCategoriesSection tenantId={tenantId} officeId={officeId} />
      ) : null}
    </Stack>
  );
}
