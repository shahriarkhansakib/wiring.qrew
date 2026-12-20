"use client";

import React, { useMemo, useState } from "react";
import { isApiError, usePlatformTenantLabels, useUpdatePlatformTenantLabels } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Skeleton, Stack } from "@/components/ui";
import { STRUCTURE_TERM_DEFAULTS, type StructureTermKey } from "@/contracts";
import { useTerms } from "@/lib/terms";
import {
  diffStructureWords,
  toStructureWordsDraft,
  toStructureWordsPayload,
  validateStructureWords,
  type StructureWordsDraft,
  type StructureWordsErrors,
} from "./structure-words-helpers";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantStructureWordsCardProps {
  readonly tenantId: string;
  readonly canUpdate: boolean;
}

export function PlatformTenantStructureWordsCard({
  tenantId,
  canUpdate,
}: PlatformTenantStructureWordsCardProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const labelsQuery = usePlatformTenantLabels(tenantId, { enabled: Boolean(tenantId) });
  const updateMutation = useUpdatePlatformTenantLabels(tenantId);

  const [draftState, setDraftState] = useState<{
    version: number;
    draft: StructureWordsDraft;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string[] | null>(null);
  const [fieldErrors, setFieldErrors] = useState<StructureWordsErrors>({});

  const server = labelsQuery.data;
  const baseline = useMemo(() => (server ? toStructureWordsDraft(server.terms) : null), [server]);
  const activeDraft =
    draftState && server && draftState.version === server.version ? draftState.draft : baseline;
  const isDirty = Boolean(
    activeDraft && baseline && JSON.stringify(activeDraft) !== JSON.stringify(baseline)
  );

  function updateField(key: StructureTermKey, form: "singular" | "plural", value: string) {
    if (!server || !activeDraft) return;
    setDraftState({
      version: server.version,
      draft: { ...activeDraft, [key]: { ...activeDraft[key], [form]: value } },
    });
    setError(null);
    setConflict(null);
    setFieldErrors({});
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!server || !activeDraft || !canUpdate || updateMutation.isPending) return;
    const errors = validateStructureWords(activeDraft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setError(null);
    setConflict(null);
    try {
      // `labels` is sent back unchanged: this card only replaces the structure words.
      const updated = await updateMutation.mutateAsync({
        expectedVersion: server.version,
        labels: server.labels,
        terms: toStructureWordsPayload(activeDraft),
      });
      setDraftState({ version: updated.version, draft: toStructureWordsDraft(updated.terms) });
      showToast(`Saved ${t.tenant} structure words`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await labelsQuery.refetch();
        if (refetched.data) {
          setConflict(diffStructureWords(server, refetched.data));
          setDraftState({
            version: refetched.data.version,
            draft: toStructureWordsDraft(refetched.data.terms),
          });
        }
        setError(err.message || "Changed in another session. Reloaded the latest values.");
        return;
      }
      setError(isApiError(err) ? err.message : `Failed to save ${t.tenant} structure words.`);
    }
  }

  const rows: ReadonlyArray<{ key: StructureTermKey; title: string }> = [
    { key: "tenant", title: t.Tenant },
    { key: "office", title: t.Office },
    { key: "member", title: t.Member },
  ];

  return (
    <Section
      title="Structure words"
      description={`What this ${t.tenant} calls its ${t.tenants}, ${t.offices} and ${t.members}. Applies to every ${t.tenant} and ${t.office} interface and their config pages. Platform screens keep the standard words. Leave both fields empty to use the default.`}
    >
      {labelsQuery.isLoading || !server || !activeDraft ? (
        labelsQuery.isError ? (
          <Alert
            variant="danger"
            title="Unable to load structure words"
            description={
              isApiError(labelsQuery.error) ? labelsQuery.error.message : "Could not load them."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void labelsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <Skeleton height="140px" />
        )
      ) : (
        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="4">
            {error ? (
              <Alert
                variant={conflict ? "warning" : "danger"}
                title={conflict ? "Structure words changed in another session" : "Unable to save"}
                description={
                  conflict && conflict.length > 0
                    ? `${error} Updated: ${conflict.join(", ")}.`
                    : error
                }
              />
            ) : null}

            <Stack gap="3">
              {rows.map(({ key, title }) => (
                <Grid key={key} columns={{ base: 1, sm: 2 }} gap="4">
                  <Input
                    label={`${title} (singular)`}
                    value={activeDraft[key].singular}
                    placeholder={STRUCTURE_TERM_DEFAULTS[key].singular}
                    disabled={!canUpdate || updateMutation.isPending}
                    error={fieldErrors[key]}
                    onChange={(e) => updateField(key, "singular", e.target.value)}
                  />
                  <Input
                    label={`${title} (plural)`}
                    value={activeDraft[key].plural}
                    placeholder={STRUCTURE_TERM_DEFAULTS[key].plural}
                    disabled={!canUpdate || updateMutation.isPending}
                    onChange={(e) => updateField(key, "plural", e.target.value)}
                  />
                </Grid>
              ))}
            </Stack>

            {canUpdate ? (
              <div className={styles.saveBar}>
                <span className={styles.saveMeta}>
                  {isDirty
                    ? `Unsaved structure word changes (version ${server.version})`
                    : `Version ${server.version}`}
                </span>
                <div className={styles.saveActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isDirty || updateMutation.isPending}
                    onClick={() => {
                      setDraftState(null);
                      setError(null);
                      setConflict(null);
                      setFieldErrors({});
                    }}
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
                    Save structure words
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
