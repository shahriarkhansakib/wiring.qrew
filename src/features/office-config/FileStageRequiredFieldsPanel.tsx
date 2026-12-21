"use client";

import React from "react";
import { Alert, Button, Checkbox, EmptyState, Section, Stack } from "@/components/ui";
import type { FieldDefinitionDto, FileStageDto } from "@/contracts";
import { toggleFieldKey } from "./file-workflow-config-helpers";
import styles from "./FileWorkflowConfigSection.module.css";

interface FileStageRequiredFieldsPanelProps {
  readonly stages: readonly FileStageDto[];
  readonly activeFileFields: readonly FieldDefinitionDto[];
  readonly serverRequiredByStage: Readonly<Record<string, string[]>>;
  readonly draftRequiredByStage: Readonly<Record<string, string[]>>;
  readonly canConfigure: boolean;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onChangeStage: (stageId: string, keys: string[]) => void;
  readonly onSaveStage: (stage: FileStageDto) => void;
}

export function FileStageRequiredFieldsPanel({
  stages,
  activeFileFields,
  serverRequiredByStage,
  draftRequiredByStage,
  canConfigure,
  isPending,
  error,
  onChangeStage,
  onSaveStage,
}: FileStageRequiredFieldsPanelProps) {
  return (
    <Section
      title="Required Fields per Stage"
      description="Choose custom fields that must be filled before moving a file into each stage."
    >
      {error ? <Alert variant="danger" title={error} /> : null}
      {activeFileFields.length === 0 ? (
        <EmptyState
          title="No file custom fields"
          description="Add custom fields for Files in Custom Fields to require them on stage moves."
        />
      ) : (
        <Stack direction="vertical" gap="3">
          {stages.map((stage) => {
            const serverKeys = serverRequiredByStage[stage.id] ?? [];
            const draftKeys = draftRequiredByStage[stage.id] ?? serverKeys;
            const isDirty =
              draftKeys.length !== serverKeys.length ||
              draftKeys.some((k) => !serverKeys.includes(k));
            return (
              <div key={stage.id} className={styles.requiredCard}>
                <div className={styles.requiredHeader}>
                  <span className={styles.stageName}>{stage.name}</span>
                  {canConfigure ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!isDirty || isPending}
                      loading={isPending}
                      onClick={() => onSaveStage(stage)}
                    >
                      Save
                    </Button>
                  ) : null}
                </div>
                <div className={styles.checkboxGrid}>
                  {activeFileFields.map((field) => (
                    <Checkbox
                      key={field.id}
                      label={field.label}
                      checked={draftKeys.includes(field.key)}
                      disabled={!canConfigure}
                      onChange={() => onChangeStage(stage.id, toggleFieldKey(draftKeys, field.key))}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </Stack>
      )}
    </Section>
  );
}
