"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useTenantVocabulary,
  useUpdatePlatformTenantVocabulary,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Grid, Input, Section, Skeleton, Stack } from "@/components/ui";
import type { TenantVocabularyDto, TenantVocabularyInput } from "@/contracts";
import { DEFAULT_TERMS, useTerms } from "@/lib/terms";
import styles from "./PlatformModuleConfigView.module.css";

interface VocabDraft {
  readonly tenant: string;
  readonly tenants: string;
  readonly office: string;
  readonly offices: string;
  readonly member: string;
  readonly members: string;
}

function toVocabDraft(input: TenantVocabularyInput): VocabDraft {
  return {
    tenant: input.tenant ?? "",
    tenants: input.tenants ?? "",
    office: input.office ?? "",
    offices: input.offices ?? "",
    member: input.member ?? "",
    members: input.members ?? "",
  };
}

function toVocabPayload(draft: VocabDraft): TenantVocabularyInput {
  const out: TenantVocabularyInput = {};
  if (draft.tenant.trim()) out.tenant = draft.tenant.trim();
  if (draft.tenants.trim()) out.tenants = draft.tenants.trim();
  if (draft.office.trim()) out.office = draft.office.trim();
  if (draft.offices.trim()) out.offices = draft.offices.trim();
  if (draft.member.trim()) out.member = draft.member.trim();
  if (draft.members.trim()) out.members = draft.members.trim();
  return out;
}

function diffVocab(prev: TenantVocabularyDto, next: TenantVocabularyDto): string[] {
  const keys: Array<keyof VocabDraft> = [
    "office",
    "offices",
    "member",
    "members",
    "tenant",
    "tenants",
  ];
  return keys
    .filter((k) => (prev.terms[k] ?? "") !== (next.terms[k] ?? ""))
    .map((k) => `${k}: ${next.effectiveTerms[k]}`);
}

export function PlatformTenantVocabularyCard({
  tenantId,
  canUpdate,
}: {
  readonly tenantId: string;
  readonly canUpdate: boolean;
}) {
  const t = useTerms();
  const { showToast } = useUiFeedback();
  const vocabQuery = useTenantVocabulary(tenantId, "platform", { enabled: Boolean(tenantId) });
  const updateVocabMutation = useUpdatePlatformTenantVocabulary(tenantId);

  const [draftState, setDraftState] = useState<{ version: number; draft: VocabDraft } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string[] | null>(null);

  const serverVocab = vocabQuery.data;
  const baseline = useMemo(() => (serverVocab ? toVocabDraft(serverVocab.terms) : null), [serverVocab]);
  const activeDraft =
    draftState && serverVocab && draftState.version === serverVocab.version
      ? draftState.draft
      : baseline;
  const isDirty = Boolean(
    activeDraft && baseline && JSON.stringify(activeDraft) !== JSON.stringify(baseline)
  );

  function updateField(key: keyof VocabDraft, value: string) {
    if (!serverVocab || !activeDraft) return;
    setDraftState({ version: serverVocab.version, draft: { ...activeDraft, [key]: value } });
    setError(null);
    setConflict(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!serverVocab || !activeDraft || !canUpdate || updateVocabMutation.isPending) return;
    setError(null);
    setConflict(null);
    try {
      const updated = await updateVocabMutation.mutateAsync({
        expectedVersion: serverVocab.version,
        terms: toVocabPayload(activeDraft),
      });
      setDraftState({ version: updated.version, draft: toVocabDraft(updated.terms) });
      showToast(`Saved ${t.tenant} vocabulary`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        const refetched = await vocabQuery.refetch();
        if (refetched.data) {
          setConflict(diffVocab(serverVocab, refetched.data));
          setDraftState({
            version: refetched.data.version,
            draft: toVocabDraft(refetched.data.terms),
          });
        }
        setError(err.message || "Vocabulary changed in another session. Reloaded latest values.");
        return;
      }
      setError(isApiError(err) ? err.message : `Failed to update ${t.tenant} vocabulary.`);
    }
  }

  return (
    <Section
      title="Workspace Vocabulary (Mock-only)"
      description={`Optional ${t.tenant}-wide word overrides for sidebars and titles.`}
    >
      {vocabQuery.isLoading || !serverVocab || !activeDraft ? (
        vocabQuery.isError ? (
          <Alert
            variant="danger"
            title="Unable to load workspace vocabulary"
            description={isApiError(vocabQuery.error) ? vocabQuery.error.message : "Could not load vocabulary."}
            action={
              <Button size="sm" variant="secondary" onClick={() => void vocabQuery.refetch()}>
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
                title={conflict ? "Vocabulary changed in another session" : "Unable to save"}
                description={
                  conflict && conflict.length > 0
                    ? `${error} Updated: ${conflict.join(", ")}.`
                    : error
                }
              />
            ) : null}

            <Grid columns={{ base: 1, sm: 2 }} gap="4">
              <Input
                label={`${t.Office} (singular)`}
                value={activeDraft.office}
                placeholder={DEFAULT_TERMS.office}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("office", e.target.value)}
              />
              <Input
                label={`${t.Offices} (plural)`}
                value={activeDraft.offices}
                placeholder={DEFAULT_TERMS.offices}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("offices", e.target.value)}
              />
              <Input
                label={`${t.Member} (singular)`}
                value={activeDraft.member}
                placeholder={DEFAULT_TERMS.member}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("member", e.target.value)}
              />
              <Input
                label={`${t.Members} (plural)`}
                value={activeDraft.members}
                placeholder={DEFAULT_TERMS.members}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("members", e.target.value)}
              />
              <Input
                label={`${t.Tenant} (singular)`}
                value={activeDraft.tenant}
                placeholder={DEFAULT_TERMS.tenant}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("tenant", e.target.value)}
              />
              <Input
                label={`${t.Tenants} (plural)`}
                value={activeDraft.tenants}
                placeholder={DEFAULT_TERMS.tenants}
                disabled={!canUpdate || updateVocabMutation.isPending}
                onChange={(e) => updateField("tenants", e.target.value)}
              />
            </Grid>

            {canUpdate ? (
              <div className={styles.saveBar}>
                <span className={styles.saveMeta}>
                  {isDirty
                    ? `Unsaved vocabulary changes (version ${serverVocab.version})`
                    : `Effective: ${serverVocab.effectiveTerms.offices} · ${serverVocab.effectiveTerms.members} (v${serverVocab.version})`}
                </span>
                <div className={styles.saveActions}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isDirty || updateVocabMutation.isPending}
                    onClick={() => {
                      setDraftState(null);
                      setError(null);
                      setConflict(null);
                    }}
                  >
                    Reset
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!isDirty || updateVocabMutation.isPending}
                    loading={updateVocabMutation.isPending}
                  >
                    Save Vocabulary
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
