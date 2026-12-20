"use client";

import React, { useMemo, useState } from "react";
import { isApiError, useTenantLabels, useUpdateTenantLabels } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Skeleton, Stack } from "@/components/ui";
import type { TenantLabelsDto, TenantLabelsInput } from "@/contracts";
import { DEFAULT_TERMS, useTerms } from "@/lib/terms";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformTenantLabelsSectionProps {
  readonly tenantId: string;
  readonly canUpdate: boolean;
}

interface TenantLabelsDraft {
  readonly tenant: string;
  readonly tenants: string;
  readonly office: string;
  readonly offices: string;
  readonly member: string;
  readonly members: string;
}

function toDraft(labels: TenantLabelsInput): TenantLabelsDraft {
  return {
    tenant: labels.tenant ?? "",
    tenants: labels.tenants ?? "",
    office: labels.office ?? "",
    offices: labels.offices ?? "",
    member: labels.member ?? "",
    members: labels.members ?? "",
  };
}

function toPayload(draft: TenantLabelsDraft): TenantLabelsInput {
  const out: TenantLabelsInput = {};
  if (draft.tenant.trim()) out.tenant = draft.tenant.trim();
  if (draft.tenants.trim()) out.tenants = draft.tenants.trim();
  if (draft.office.trim()) out.office = draft.office.trim();
  if (draft.offices.trim()) out.offices = draft.offices.trim();
  if (draft.member.trim()) out.member = draft.member.trim();
  if (draft.members.trim()) out.members = draft.members.trim();
  return out;
}

function diffTenantLabels(prev: TenantLabelsDto, next: TenantLabelsDto): string[] {
  const keys: Array<keyof TenantLabelsDraft> = [
    "office",
    "offices",
    "member",
    "members",
    "tenant",
    "tenants",
  ];
  const diffs: string[] = [];
  for (const key of keys) {
    if ((prev.labels[key] ?? "") !== (next.labels[key] ?? "")) {
      diffs.push(`${key}: ${next.effectiveLabels[key]}`);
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
  const labelsQuery = useTenantLabels(tenantId, "platform", { enabled: Boolean(tenantId) });
  const updateMutation = useUpdateTenantLabels(tenantId, "platform");

  const [draftState, setDraftState] = useState<{
    version: number;
    draft: TenantLabelsDraft;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [conflictChanges, setConflictChanges] = useState<string[] | null>(null);

  const serverData = labelsQuery.data;
  const baseline = useMemo(
    () => (serverData ? toDraft(serverData.labels) : null),
    [serverData]
  );
  const activeDraft =
    draftState && serverData && draftState.version === serverData.version
      ? draftState.draft
      : baseline;

  const isDirty = Boolean(
    activeDraft && baseline && JSON.stringify(activeDraft) !== JSON.stringify(baseline)
  );

  function updateField(key: keyof TenantLabelsDraft, value: string) {
    if (!serverData || !activeDraft) return;
    setDraftState({
      version: serverData.version,
      draft: { ...activeDraft, [key]: value },
    });
    setFormError(null);
    setConflictChanges(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!serverData || !activeDraft || !canUpdate || updateMutation.isPending) return;
    setFormError(null);
    setConflictChanges(null);

    try {
      const updated = await updateMutation.mutateAsync({
        expectedVersion: serverData.version,
        labels: toPayload(activeDraft),
      });
      setDraftState({ version: updated.version, draft: toDraft(updated.labels) });
      showToast(`Saved ${t.tenant} labels`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await labelsQuery.refetch();
        if (refetched.data) {
          setConflictChanges(diffTenantLabels(serverData, refetched.data));
          setDraftState({
            version: refetched.data.version,
            draft: toDraft(refetched.data.labels),
          });
        }
        setFormError(
          err.message ||
            "Labels were updated by another session. Reloaded the latest values."
        );
        return;
      }
      setFormError(isApiError(err) ? err.message : `Failed to update ${t.tenant} labels.`);
    }
  }

  return (
    <Section
      title={`${t.Tenant} Labels`}
      description={`Customize ${t.tenant}-wide vocabulary. Leave blank to use Qrew defaults; module pages can still override per ${t.office}.`}
    >
      {labelsQuery.isLoading || !serverData || !activeDraft ? (
        labelsQuery.isError ? (
          <Alert
            variant="danger"
            title={`Unable to load ${t.tenant} labels`}
            description={
              isApiError(labelsQuery.error)
                ? labelsQuery.error.message
                : "Could not load labels."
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
        <form onSubmit={(e) => void handleSave(e)}>
          <Stack gap="4">
            {formError ? (
              <Alert
                variant={conflictChanges ? "warning" : "danger"}
                title={conflictChanges ? "Labels changed in another session" : "Unable to save"}
                description={
                  conflictChanges && conflictChanges.length > 0
                    ? `${formError} Updated: ${conflictChanges.join(", ")}.`
                    : formError
                }
              />
            ) : null}

            <Grid columns={{ base: 1, sm: 2 }} gap="4">
              <Input
                label={`${t.Office} (singular)`}
                value={activeDraft.office}
                placeholder={DEFAULT_TERMS.office}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("office", e.target.value)}
              />
              <Input
                label={`${t.Offices} (plural)`}
                value={activeDraft.offices}
                placeholder={DEFAULT_TERMS.offices}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("offices", e.target.value)}
              />
              <Input
                label={`${t.Member} (singular)`}
                value={activeDraft.member}
                placeholder={DEFAULT_TERMS.member}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("member", e.target.value)}
              />
              <Input
                label={`${t.Members} (plural)`}
                value={activeDraft.members}
                placeholder={DEFAULT_TERMS.members}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("members", e.target.value)}
              />
              <Input
                label={`${t.Tenant} (singular)`}
                value={activeDraft.tenant}
                placeholder={DEFAULT_TERMS.tenant}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("tenant", e.target.value)}
              />
              <Input
                label={`${t.Tenants} (plural)`}
                value={activeDraft.tenants}
                placeholder={DEFAULT_TERMS.tenants}
                disabled={!canUpdate || updateMutation.isPending}
                onChange={(e) => updateField("tenants", e.target.value)}
              />
            </Grid>

            {canUpdate ? (
              <div className={styles.saveBar}>
                <span className={styles.saveMeta}>
                  {isDirty
                    ? `Unsaved label changes (version ${serverData.version})`
                    : `Effective: ${serverData.effectiveLabels.offices} · ${serverData.effectiveLabels.members} (v${serverData.version})`}
                </span>
                <div className={styles.saveActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isDirty || updateMutation.isPending}
                    onClick={() => {
                      setDraftState(null);
                      setFormError(null);
                      setConflictChanges(null);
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
