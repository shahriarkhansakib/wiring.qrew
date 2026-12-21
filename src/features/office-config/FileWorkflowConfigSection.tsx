"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCommerceFieldDefinitions,
  useCreateOpsFileStage,
  useOpsFileWorkflow,
  useReorderOpsFileStages,
  useReplaceOpsFileTransitions,
  useRetireOpsFileStage,
  useSetOpsFileStageRequiredFields,
  useUpdateOpsFileStage,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, EmptyState, Section, Skeleton, Stack } from "@/components/ui";
import type { FileStageDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { FileStageAddForm } from "./FileStageAddForm";
import { FileStageEditModal } from "./FileStageEditModal";
import { FileStageRequiredFieldsPanel } from "./FileStageRequiredFieldsPanel";
import { FileTransitionsMatrix } from "./FileTransitionsMatrix";
import {
  buildTransitionSet,
  mapWorkflowConfigApiError,
  reorderStageIdsByOffset,
  slugifyFileStageKey,
  transitionPairKey,
} from "./file-workflow-config-helpers";
import styles from "./FileWorkflowConfigSection.module.css";

interface FileWorkflowConfigSectionProps {
  readonly tenantId: string;
  readonly officeId: string;
}

export function FileWorkflowConfigSection({
  tenantId,
  officeId,
}: FileWorkflowConfigSectionProps) {
  const t = useTerms();
  const { confirmDialog, showToast } = useUiFeedback();
  const scope = { type: "office" as const, tenantId, officeId };
  const canConfigure = useCan("office.ops.file.stages.configure", scope).allowed;

  const workflowQuery = useOpsFileWorkflow(tenantId, officeId);
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "file");

  const createStage = useCreateOpsFileStage(tenantId, officeId);
  const updateStage = useUpdateOpsFileStage(tenantId, officeId);
  const reorderStages = useReorderOpsFileStages(tenantId, officeId);
  const retireStage = useRetireOpsFileStage(tenantId, officeId);
  const replaceTransitions = useReplaceOpsFileTransitions(tenantId, officeId);
  const setRequiredFields = useSetOpsFileStageRequiredFields(tenantId, officeId);

  const [newName, setNewName] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newKeyTouched, setNewKeyTouched] = useState(false);
  const [newColor, setNewColor] = useState("");
  const [stageError, setStageError] = useState<string | null>(null);
  const [stageFieldErrors, setStageFieldErrors] = useState<Record<string, string>>({});

  const [editingStage, setEditingStage] = useState<FileStageDto | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  const [draftTransitions, setDraftTransitions] = useState<Set<string> | null>(null);
  const [transitionsError, setTransitionsError] = useState<string | null>(null);

  const [draftRequiredByStage, setDraftRequiredByStage] = useState<Record<string, string[]>>({});
  const [requiredError, setRequiredError] = useState<string | null>(null);

  const stages = useMemo(
    () =>
      (workflowQuery.data?.stages ?? [])
        .filter((s) => s.retiredAt === null)
        .slice()
        .sort((a, b) => a.position - b.position),
    [workflowQuery.data]
  );

  const serverTransitionSet = useMemo(
    () => buildTransitionSet(workflowQuery.data?.transitions ?? []),
    [workflowQuery.data]
  );
  const activeTransitionSet = draftTransitions ?? serverTransitionSet;
  const transitionsDirty = useMemo(() => {
    if (!draftTransitions) return false;
    if (draftTransitions.size !== serverTransitionSet.size) return true;
    for (const k of draftTransitions) {
      if (!serverTransitionSet.has(k)) return true;
    }
    return false;
  }, [draftTransitions, serverTransitionSet]);

  const activeFileFields = useMemo(
    () =>
      (fieldsQuery.data ?? [])
        .filter((f) => f.retiredAt === null)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [fieldsQuery.data]
  );

  const serverRequiredByStage = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const s of stages) map[s.id] = [];
    for (const rf of workflowQuery.data?.requiredFields ?? []) {
      map[rf.stageId] = [...(map[rf.stageId] ?? []), rf.fieldKey];
    }
    return map;
  }, [stages, workflowQuery.data]);

  if (workflowQuery.isLoading) {
    return (
      <Stack direction="vertical" gap="4" role="status" aria-live="polite" aria-busy="true">
        <Skeleton height="160px" />
        <Skeleton height="160px" />
      </Stack>
    );
  }

  if (workflowQuery.isError || !workflowQuery.data) {
    const err = workflowQuery.error;
    const isForbidden = isApiError(err) && err.status === 403;
    return (
      <Alert
        variant={isForbidden ? "warning" : "danger"}
        title={isForbidden ? "Access restricted" : "Unable to load workflow stages"}
        description={isApiError(err) ? err.message : "An unexpected error occurred."}
        action={
          isForbidden ? undefined : (
            <Button size="sm" variant="secondary" onClick={() => void workflowQuery.refetch()}>
              Retry
            </Button>
          )
        }
      />
    );
  }

  async function handleAddStage(e: React.FormEvent) {
    e.preventDefault();
    if (!canConfigure || createStage.isPending) return;
    setStageError(null);
    setStageFieldErrors({});

    const trimmedName = newName.trim();
    const trimmedKey = (newKeyTouched ? newKey : slugifyFileStageKey(trimmedName)).trim();
    if (!trimmedName) {
      setStageFieldErrors({ name: "Stage name is required" });
      return;
    }
    if (!trimmedKey) {
      setStageFieldErrors({ key: "Stage key is required" });
      return;
    }

    try {
      await createStage.mutateAsync({ key: trimmedKey, name: trimmedName, color: newColor || null });
      setNewName("");
      setNewKey("");
      setNewKeyTouched(false);
      setNewColor("");
      showToast(`Added stage "${trimmedName}"`, "success");
    } catch (err) {
      const mapped = mapWorkflowConfigApiError(err, "Failed to add stage.");
      setStageError(mapped.formError);
      setStageFieldErrors(mapped.fieldErrors);
    }
  }

  async function handleMoveStage(stageId: string, offset: -1 | 1) {
    if (!canConfigure || reorderStages.isPending) return;
    const nextIds = reorderStageIdsByOffset(stages, stageId, offset);
    if (!nextIds) return;
    setStageError(null);
    try {
      await reorderStages.mutateAsync({ stageIds: nextIds });
      showToast("Stage order updated", "success");
    } catch (err) {
      setStageError(isApiError(err) ? err.message : "Failed to reorder stages.");
    }
  }

  function handleRetireStage(stage: FileStageDto) {
    if (!canConfigure || retireStage.isPending) return;
    confirmDialog({
      title: `Retire "${stage.name}"`,
      message: `Retire stage "${stage.name}"? Transitions touching this stage will be removed. Stages with open records cannot be retired.`,
      confirmText: "Retire Stage",
      onConfirm: () => {
        setStageError(null);
        void retireStage
          .mutateAsync(stage.id)
          .then(() => showToast(`Retired stage "${stage.name}"`, "success"))
          .catch((err) => setStageError(isApiError(err) ? err.message : "Failed to retire stage."));
      },
    });
  }

  async function handleSaveEditStage(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStage || !canConfigure || updateStage.isPending) return;
    setEditError(null);
    const trimmed = editName.trim();
    if (!trimmed) {
      setEditError("Stage name is required");
      return;
    }
    try {
      await updateStage.mutateAsync({
        stageId: editingStage.id,
        body: { name: trimmed, color: editColor || null },
      });
      showToast(`Updated stage "${trimmed}"`, "success");
      setEditingStage(null);
    } catch (err) {
      setEditError(isApiError(err) ? err.message : "Failed to update stage.");
    }
  }

  async function handleSaveTransitions() {
    if (!canConfigure || replaceTransitions.isPending) return;
    setTransitionsError(null);
    const pairs: Array<{ fromStageId: string; toStageId: string }> = [];
    for (const from of stages) {
      for (const to of stages) {
        if (from.id !== to.id && activeTransitionSet.has(transitionPairKey(from.id, to.id))) {
          pairs.push({ fromStageId: from.id, toStageId: to.id });
        }
      }
    }
    try {
      await replaceTransitions.mutateAsync({ transitions: pairs });
      setDraftTransitions(null);
      showToast("Allowed transitions saved", "success");
    } catch (err) {
      setTransitionsError(isApiError(err) ? err.message : "Failed to save transitions.");
    }
  }

  async function handleSaveRequiredFields(stage: FileStageDto) {
    if (!canConfigure || setRequiredFields.isPending) return;
    setRequiredError(null);
    const fieldKeys = draftRequiredByStage[stage.id] ?? serverRequiredByStage[stage.id] ?? [];
    try {
      await setRequiredFields.mutateAsync({ stageId: stage.id, body: { fieldKeys } });
      setDraftRequiredByStage((prev) => {
        const next = { ...prev };
        delete next[stage.id];
        return next;
      });
      showToast(`Saved required fields for "${stage.name}"`, "success");
    } catch (err) {
      setRequiredError(isApiError(err) ? err.message : "Failed to save required fields.");
    }
  }

  return (
    <div className={styles.root}>
      {!canConfigure ? (
        <Alert
          variant="info"
          title="Read-only workflow view"
          description={`You can view stages for this ${t.office}, but you need stage configuration permission to edit them.`}
        />
      ) : null}

      <Section
        title="Stages"
        description="Define the ordered stages files move through in this workflow."
      >
        {stageError ? <Alert variant="danger" title={stageError} /> : null}
        {stages.length === 0 ? (
          <EmptyState
            title="No active stages"
            description="Create a stage below to start building the file workflow."
          />
        ) : (
          <div className={styles.stageList}>
            {stages.map((stage, index) => (
              <div key={stage.id} className={styles.stageRow}>
                <div className={styles.stageMeta}>
                  <span
                    className={styles.stageDot}
                    style={{ "--local-stage-color": stage.color ?? "var(--accent-default)" }}
                  />
                  <span className={styles.stageName}>{stage.name}</span>
                  <span className={styles.stageKey}>{stage.key}</span>
                </div>
                {canConfigure ? (
                  <div className={styles.stageActions}>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={index === 0 || reorderStages.isPending}
                      onClick={() => void handleMoveStage(stage.id, -1)}
                    >
                      Up
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={index === stages.length - 1 || reorderStages.isPending}
                      onClick={() => void handleMoveStage(stage.id, 1)}
                    >
                      Down
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingStage(stage);
                        setEditName(stage.name);
                        setEditColor(stage.color ?? "");
                        setEditError(null);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={retireStage.isPending}
                      onClick={() => handleRetireStage(stage)}
                    >
                      Retire
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {canConfigure ? (
          <FileStageAddForm
            name={newName}
            stageKey={newKey}
            color={newColor}
            fieldErrors={stageFieldErrors}
            isPending={createStage.isPending}
            onChangeName={(val) => {
              setNewName(val);
              if (!newKeyTouched) setNewKey(slugifyFileStageKey(val));
            }}
            onChangeKey={(val) => {
              setNewKey(val);
              setNewKeyTouched(true);
            }}
            onChangeColor={setNewColor}
            onSubmit={(e) => void handleAddStage(e)}
          />
        ) : null}
      </Section>

      <FileTransitionsMatrix
        stages={stages}
        activeTransitionSet={activeTransitionSet}
        transitionsDirty={transitionsDirty}
        canConfigure={canConfigure}
        isPending={replaceTransitions.isPending}
        error={transitionsError}
        onToggle={setDraftTransitions}
        onSave={() => void handleSaveTransitions()}
      />

      <FileStageRequiredFieldsPanel
        stages={stages}
        activeFileFields={activeFileFields}
        serverRequiredByStage={serverRequiredByStage}
        draftRequiredByStage={draftRequiredByStage}
        canConfigure={canConfigure}
        isPending={setRequiredFields.isPending}
        error={requiredError}
        onChangeStage={(stageId, keys) =>
          setDraftRequiredByStage((prev) => ({ ...prev, [stageId]: keys }))
        }
        onSaveStage={(stage) => void handleSaveRequiredFields(stage)}
      />

      <FileStageEditModal
        stage={editingStage}
        name={editName}
        color={editColor}
        error={editError}
        isPending={updateStage.isPending}
        onChangeName={setEditName}
        onChangeColor={setEditColor}
        onClose={() => setEditingStage(null)}
        onSubmit={(e) => void handleSaveEditStage(e)}
      />
    </div>
  );
}
