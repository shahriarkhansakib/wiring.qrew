"use client";

import React from "react";
import { Alert, Button, Checkbox, EmptyState, Section } from "@/components/ui";
import type { FileStageDto } from "@/contracts";
import { toggleTransitionPair, transitionPairKey } from "./file-workflow-config-helpers";
import styles from "./FileWorkflowConfigSection.module.css";

interface FileTransitionsMatrixProps {
  readonly stages: readonly FileStageDto[];
  readonly activeTransitionSet: ReadonlySet<string>;
  readonly transitionsDirty: boolean;
  readonly canConfigure: boolean;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onToggle: (next: Set<string>) => void;
  readonly onSave: () => void;
}

export function FileTransitionsMatrix({
  stages,
  activeTransitionSet,
  transitionsDirty,
  canConfigure,
  isPending,
  error,
  onToggle,
  onSave,
}: FileTransitionsMatrixProps) {
  return (
    <Section
      title="Allowed Transitions"
      description="Select which target stages are reachable from each stage."
      actions={
        canConfigure ? (
          <Button
            size="sm"
            variant="primary"
            disabled={!transitionsDirty || isPending}
            loading={isPending}
            onClick={onSave}
          >
            Save Transitions
          </Button>
        ) : undefined
      }
    >
      {error ? <Alert variant="danger" title={error} /> : null}
      {stages.length < 2 ? (
        <EmptyState
          title="Need at least two stages"
          description="Add at least two active stages to configure transitions."
        />
      ) : (
        <div className={styles.matrixWrap}>
          <table className={styles.matrixTable}>
            <thead>
              <tr>
                <th>From \ To</th>
                {stages.map((to) => (
                  <th key={to.id}>{to.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stages.map((from) => (
                <tr key={from.id}>
                  <td>{from.name}</td>
                  {stages.map((to) => {
                    const isSelf = from.id === to.id;
                    const checked = activeTransitionSet.has(transitionPairKey(from.id, to.id));
                    return (
                      <td key={to.id}>
                        <Checkbox
                          label=""
                          aria-label={`Allow transition from ${from.name} to ${to.name}`}
                          checked={checked}
                          disabled={isSelf || !canConfigure}
                          onChange={() =>
                            onToggle(toggleTransitionPair(activeTransitionSet, from.id, to.id))
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
