"use client";

import React, { useMemo, useState } from "react";
import { isApiError, usePlatformTenantLabels, useUpdatePlatformTenantLabels } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Separator, Skeleton, Stack } from "@/components/ui";
import {
  MODULE_LABEL_DEFAULTS,
  type OfficeModuleKey,
  type StructureTermKey,
} from "@/contracts";
import { CONFIGURABLE_FEATURE_MODULES } from "@/lib/module-labels";
import { useTerms } from "@/lib/terms";
import {
  diffTenantLabelsAndTerms,
  toModuleLabelsPayload,
  toStructureTermsPayload,
  toTenantLabelsFormDraft,
  validateStructureTermsDraft,
  type TenantLabelsFormDraft,
} from "./platform-tenant-labels-helpers";
import { PlatformStructureWordsFields } from "./PlatformStructureWordsFields";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantLabelsSectionProps {
  readonly tenantId: string;
  readonly canUpdate: boolean;
}

export function PlatformTenantLabelsSection({
  tenantId,
  canUpdate,
}: PlatformTenantLabelsSectionProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();

  const labelsQuery = usePlatformTenantLabels(tenantId, { enabled: Boolean(tenantId) });
  const updateLabelsMutation = useUpdatePlatformTenantLabels(tenantId);

  const [draftState, setDraftState] = useState<{
    version: number;
    draft: TenantLabelsFormDraft;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflictDiffs, setConflictDiffs] = useState<string[] | null>(null);

  const serverLabels = labelsQuery.data;
  const baselineDraft = useMemo(
    () => (serverLabels ? toTenantLabelsFormDraft(serverLabels) : null),
    [serverLabels]
  );
  const activeDraft =
    draftState && serverLabels && draftState.version === serverLabels.version
      ? draftState.draft
      : baselineDraft;

  const isDirty = Boolean(
    activeDraft &&
      baselineDraft &&
      JSON.stringify(activeDraft) !== JSON.stringify(baselineDraft)
  );

  function updateModuleField(
    moduleKey: OfficeModuleKey,
    field: "nav" | "singular" | "plural",
    value: string
  ) {
    if (!serverLabels || !activeDraft) return;
    setDraftState({
      version: serverLabels.version,
      draft: {
        ...activeDraft,
        labels: {
          ...activeDraft.labels,
          [moduleKey]: { ...activeDraft.labels[moduleKey], [field]: value },
        },
      },
    });
    setFormError(null);
    setConflictDiffs(null);
  }

  function updateTermField(key: StructureTermKey, field: "singular" | "plural", value: string) {
    if (!serverLabels || !activeDraft) return;
    setDraftState({
      version: serverLabels.version,
      draft: {
        ...activeDraft,
        terms: {
          ...activeDraft.terms,
          [key]: { ...activeDraft.terms[key], [field]: value },
        },
      },
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[`terms.${key}.singular`];
      delete next[`terms.${key}.plural`];
      return next;
    });
    setFormError(null);
    setConflictDiffs(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!serverLabels || !activeDraft || !canUpdate || updateLabelsMutation.isPending) return;
    setFormError(null);
    setConflictDiffs(null);

    const nextFieldErrors = validateStructureTermsDraft(activeDraft.terms);
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }
    setFieldErrors({});

    try {
      const updated = await updateLabelsMutation.mutateAsync({
        expectedVersion: serverLabels.version,
        labels: toModuleLabelsPayload(activeDraft.labels),
        terms: toStructureTermsPayload(activeDraft.terms),
      });
      setDraftState({ version: updated.version, draft: toTenantLabelsFormDraft(updated) });
      showToast(`Saved ${t.tenant} labels and structure words`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await labelsQuery.refetch();
        if (refetched.data) {
          setConflictDiffs(diffTenantLabelsAndTerms(serverLabels, refetched.data));
          setDraftState({
            version: refetched.data.version,
            draft: toTenantLabelsFormDraft(refetched.data),
          });
        }
        setFormError(err.message || "Labels changed in another session. Reloaded latest values.");
        return;
      }
      setFormError(isApiError(err) ? err.message : `Failed to update ${t.tenant} labels.`);
    }
  }

  return (
    <Section
      title={`${t.Tenant} Labels & Structure Words`}
      description={`Per-module labels for the ${t.tenant} interface (sidebar and titles) and structure words across ${t.tenant} and ${t.office} workspaces. Does not change individual ${t.office} module labels. Leave blank to use Qrew defaults.`}
    >
      {labelsQuery.isLoading || !serverLabels || !activeDraft ? (
        labelsQuery.isError ? (
          <Alert
            variant="danger"
            title={`Unable to load ${t.tenant} labels`}
            description={
              isApiError(labelsQuery.error) ? labelsQuery.error.message : "Could not load labels."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void labelsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <Skeleton height="200px" />
        )
      ) : (
        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="5">
            {formError ? (
              <Alert
                variant={conflictDiffs ? "warning" : "danger"}
                title={conflictDiffs ? "Labels changed in another session" : "Unable to save"}
                description={
                  conflictDiffs && conflictDiffs.length > 0
                    ? `${formError} Updated: ${conflictDiffs.join(", ")}.`
                    : formError
                }
              />
            ) : null}

            <PlatformStructureWordsFields
              termsDraft={activeDraft.terms}
              disabled={!canUpdate || updateLabelsMutation.isPending}
              fieldErrors={fieldErrors}
              onChange={updateTermField}
            />

            <Separator />

            <Stack gap="3">
              <div className={styles.settingInfo}>
                <span className={styles.settingTitle}>{`${t.Tenant} Interface Module Labels`}</span>
                <p className={styles.settingDescription}>
                  {`Shown in the ${t.tenant} sidebar and ${t.tenant} views. Individual ${t.offices} use their own labels or Qrew defaults.`}
                </p>
              </div>

              {CONFIGURABLE_FEATURE_MODULES.map((moduleKey) => {
                const def = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;
                const entry = activeDraft.labels[moduleKey] ?? {};
                return (
                  <Grid key={moduleKey} columns={{ base: 1, md: 3 }} gap="3">
                    <Input
                      label={`${def.nav} nav`}
                      value={entry.nav ?? ""}
                      placeholder={def.nav}
                      disabled={!canUpdate || updateLabelsMutation.isPending}
                      onChange={(e) => updateModuleField(moduleKey, "nav", e.target.value)}
                    />
                    <Input
                      label={`${def.nav} singular`}
                      value={entry.singular ?? ""}
                      placeholder={def.singular ?? def.nav}
                      disabled={!canUpdate || updateLabelsMutation.isPending}
                      onChange={(e) => updateModuleField(moduleKey, "singular", e.target.value)}
                    />
                    <Input
                      label={`${def.nav} plural`}
                      value={entry.plural ?? ""}
                      placeholder={def.plural ?? def.nav}
                      disabled={!canUpdate || updateLabelsMutation.isPending}
                      onChange={(e) => updateModuleField(moduleKey, "plural", e.target.value)}
                    />
                  </Grid>
                );
              })}
            </Stack>

            {canUpdate ? (
              <div className={styles.saveBar}>
                <span className={styles.saveMeta}>
                  {isDirty
                    ? `Unsaved changes (version ${serverLabels.version})`
                    : `Version ${serverLabels.version}`}
                </span>
                <div className={styles.saveActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isDirty || updateLabelsMutation.isPending}
                    onClick={() => {
                      setDraftState(null);
                      setFormError(null);
                      setFieldErrors({});
                      setConflictDiffs(null);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!isDirty || updateLabelsMutation.isPending}
                    loading={updateLabelsMutation.isPending}
                  >
                    Save Labels
                  </Button>
                </div>
              </div>
            ) : null}
          </Stack>
        </form>
      )}
    </Section>
  );
}
