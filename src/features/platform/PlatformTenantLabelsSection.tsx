"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  usePlatformTenantLabels,
  useUpdatePlatformTenantLabels,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Skeleton, Stack } from "@/components/ui";
import {
  MODULE_LABEL_DEFAULTS,
  type OfficeModuleKey,
  type TenantLabelsDto,
  type TenantLabelsMap,
} from "@/contracts";
import { CONFIGURABLE_FEATURE_MODULES } from "@/lib/module-labels";
import { useTerms } from "@/lib/terms";
import { PlatformTenantStructureWordsCard } from "./PlatformTenantStructureWordsCard";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantLabelsSectionProps {
  readonly tenantId: string;
  readonly canUpdate: boolean;
}

type ModuleLabelDraftMap = Partial<
  Record<OfficeModuleKey, { nav?: string; singular?: string; plural?: string }>
>;

function toModuleDraft(labels: TenantLabelsMap): ModuleLabelDraftMap {
  const out: ModuleLabelDraftMap = {};
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const entry = labels[key];
    if (entry) {
      out[key] = { nav: entry.nav ?? "", singular: entry.singular ?? "", plural: entry.plural ?? "" };
    }
  }
  return out;
}

function toModuleLabelsPayload(draft: ModuleLabelDraftMap): TenantLabelsMap {
  const out: Record<string, Record<string, string>> = {};
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const entry = draft[key];
    if (!entry) continue;
    const cleaned: Record<string, string> = {};
    if (entry.nav?.trim()) cleaned.nav = entry.nav.trim();
    if (entry.singular?.trim()) cleaned.singular = entry.singular.trim();
    if (entry.plural?.trim()) cleaned.plural = entry.plural.trim();
    if (Object.keys(cleaned).length > 0) out[key] = cleaned;
  }
  return out as TenantLabelsMap;
}

function diffModuleLabels(prev: TenantLabelsDto, next: TenantLabelsDto): string[] {
  const diffs: string[] = [];
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const a = prev.labels[key];
    const b = next.labels[key];
    if (
      (a?.nav ?? "") !== (b?.nav ?? "") ||
      (a?.singular ?? "") !== (b?.singular ?? "") ||
      (a?.plural ?? "") !== (b?.plural ?? "")
    ) {
      const def = MODULE_LABEL_DEFAULTS[key] as Readonly<Record<string, string>>;
      diffs.push(`${def.nav} (${b?.nav ?? def.nav})`);
    }
  }
  return diffs;
}

export function PlatformTenantLabelsSection({
  tenantId,
  canUpdate,
}: PlatformTenantLabelsSectionProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();

  const labelsQuery = usePlatformTenantLabels(tenantId, { enabled: Boolean(tenantId) });
  const updateLabelsMutation = useUpdatePlatformTenantLabels(tenantId);

  const [moduleDraftState, setModuleDraftState] = useState<{
    version: number;
    draft: ModuleLabelDraftMap;
  } | null>(null);
  const [moduleError, setModuleError] = useState<string | null>(null);
  const [moduleConflict, setModuleConflict] = useState<string[] | null>(null);

  const serverLabels = labelsQuery.data;
  const baselineModuleDraft = useMemo(
    () => (serverLabels ? toModuleDraft(serverLabels.labels) : null),
    [serverLabels]
  );
  const activeModuleDraft =
    moduleDraftState && serverLabels && moduleDraftState.version === serverLabels.version
      ? moduleDraftState.draft
      : baselineModuleDraft;
  const isModuleDirty = Boolean(
    activeModuleDraft &&
      baselineModuleDraft &&
      JSON.stringify(activeModuleDraft) !== JSON.stringify(baselineModuleDraft)
  );

  function updateModuleField(
    moduleKey: OfficeModuleKey,
    field: "nav" | "singular" | "plural",
    value: string
  ) {
    if (!serverLabels || !activeModuleDraft) return;
    setModuleDraftState({
      version: serverLabels.version,
      draft: {
        ...activeModuleDraft,
        [moduleKey]: { ...activeModuleDraft[moduleKey], [field]: value },
      },
    });
    setModuleError(null);
    setModuleConflict(null);
  }

  async function handleSaveModules(e: React.FormEvent) {
    e.preventDefault();
    if (!serverLabels || !activeModuleDraft || !canUpdate || updateLabelsMutation.isPending) return;
    setModuleError(null);
    setModuleConflict(null);
    try {
      const updated = await updateLabelsMutation.mutateAsync({
        expectedVersion: serverLabels.version,
        labels: toModuleLabelsPayload(activeModuleDraft),
      });
      setModuleDraftState({ version: updated.version, draft: toModuleDraft(updated.labels) });
      showToast(`Saved ${t.tenant} module labels`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await labelsQuery.refetch();
        if (refetched.data) {
          setModuleConflict(diffModuleLabels(serverLabels, refetched.data));
          setModuleDraftState({
            version: refetched.data.version,
            draft: toModuleDraft(refetched.data.labels),
          });
        }
        setModuleError(err.message || "Labels changed in another session. Reloaded latest values.");
        return;
      }
      setModuleError(isApiError(err) ? err.message : `Failed to update ${t.tenant} labels.`);
    }
  }

  return (
    <Stack gap="5">
      <Section
        title={`${t.Tenant} Labels`}
        description={`Module labels shown in this ${t.tenant}'s own interface (its sidebar). ${t.Offices} do not inherit them: each ${t.office} sets its own. Leave a field empty to use the default.`}
      >
        {labelsQuery.isLoading || !serverLabels || !activeModuleDraft ? (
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
            <Skeleton height="160px" />
          )
        ) : (
          <form onSubmit={(e) => void handleSaveModules(e)}>
            <Stack gap="4">
              {moduleError ? (
                <Alert
                  variant={moduleConflict ? "warning" : "danger"}
                  title={moduleConflict ? "Labels changed in another session" : "Unable to save"}
                  description={
                    moduleConflict && moduleConflict.length > 0
                      ? `${moduleError} Updated: ${moduleConflict.join(", ")}.`
                      : moduleError
                  }
                />
              ) : null}

              <Stack gap="3">
                {CONFIGURABLE_FEATURE_MODULES.map((moduleKey) => {
                  const def = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;
                  const entry = activeModuleDraft[moduleKey] ?? {};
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
                    {isModuleDirty
                      ? `Unsaved label changes (version ${serverLabels.version})`
                      : `Version ${serverLabels.version}`}
                  </span>
                  <div className={styles.saveActions}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!isModuleDirty || updateLabelsMutation.isPending}
                      onClick={() => {
                        setModuleDraftState(null);
                        setModuleError(null);
                        setModuleConflict(null);
                      }}
                    >
                      Reset
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!isModuleDirty || updateLabelsMutation.isPending}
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

      <PlatformTenantStructureWordsCard tenantId={tenantId} canUpdate={canUpdate} />
    </Stack>
  );
}
