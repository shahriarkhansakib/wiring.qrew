"use client";

import React from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  QrewIcon,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { MemberTaskDto } from "@/contracts";
import {
  computeChecklistStats,
  extractMemberActionError,
  getPriorityBadgeVariant,
} from "../lib/member-helpers";
import styles from "../Member.module.css";
import { useTerms } from "@/lib/terms";

interface MemberChecklistSectionProps {
  tasks: MemberTaskDto[];
  hasDepartment: boolean;
  isLoading: boolean;
  isFetching: boolean;
  queryError: unknown;
  mutationError: unknown;
  pendingTaskId: string | null;
  onAddDuty: () => void;
  onToggleTask: (task: MemberTaskDto) => void;
  onRetry: () => void;
  onDismissMutationError: () => void;
}

/** Daily operational duties card with loading, empty, and retryable error/conflict states. */
export function MemberChecklistSection({
  tasks,
  hasDepartment,
  isLoading,
  isFetching,
  queryError,
  mutationError,
  pendingTaskId,
  onAddDuty,
  onToggleTask,
  onRetry,
  onDismissMutationError,
}: MemberChecklistSectionProps) {
  const terms = useTerms();
  const { total, completed } = computeChecklistStats(tasks);
  const parsedQueryError = extractMemberActionError(queryError);
  const parsedMutationError = extractMemberActionError(mutationError);

  return (
    <Card>
      <CardHeader className={styles.cardHeaderSplit}>
        <div>
          <CardTitle>My Today&apos;s Assigned Duties</CardTitle>
          <CardDescription>
            {isLoading ? "Loading shift duties…" : `${completed} of ${total} duties completed today`}
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          id="btn-add-member-task"
          onClick={onAddDuty}
          disabled={!hasDepartment || isLoading || Boolean(parsedQueryError)}
          title={hasDepartment ? undefined : `This ${terms.office} has no department to hold the task.`}
          leftIcon={<QrewIcon name="plus" size={14} />}
        >
          Add Task
        </Button>
      </CardHeader>

      <CardContent>
        <Stack gap="3">
          {parsedMutationError ? (
            <Alert
              variant={parsedMutationError.isForbidden ? "warning" : "danger"}
              title={
                parsedMutationError.isConflict
                  ? "Duty updated elsewhere"
                  : "Couldn't update duty"
              }
              description={parsedMutationError.message}
              action={
                !parsedMutationError.isForbidden ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={isFetching}
                    onClick={() => {
                      onDismissMutationError();
                      onRetry();
                    }}
                  >
                    Retry
                  </Button>
                ) : undefined
              }
            />
          ) : null}

          {isLoading ? (
            <Stack gap="2" role="status" aria-live="polite" aria-busy="true">
              <span className="sr-only">Loading assigned duties…</span>
              {[0, 1, 2].map((row) => (
                <div className={styles.checklistItem} key={row} aria-hidden="true">
                  <Skeleton variant="rect" width="var(--space-5)" height="var(--space-5)" />
                  <div className={styles.checklistContent}>
                    <Skeleton width="68%" />
                    <Skeleton width="42%" />
                  </div>
                  <Skeleton width="var(--space-12)" />
                </div>
              ))}
            </Stack>
          ) : parsedQueryError ? (
            parsedQueryError.isForbidden ? (
              <Alert
                variant="warning"
                title="You don't have access to this checklist"
                description={`Viewing ${terms.member} duties requires the office.workspace.task.read permission.`}
              />
            ) : (
              <Alert
                variant="danger"
                title="Couldn't load duties"
                description={parsedQueryError.message}
                action={
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={onRetry}
                    loading={isFetching}
                  >
                    Retry
                  </Button>
                }
              />
            )
          ) : tasks.length === 0 ? (
            <EmptyState
              icon="check"
              variant="plain"
              size="sm"
              title="No duties assigned"
              description="No duties currently assigned for this shift. Add one above."
            />
          ) : (
            <Stack gap="2">
              {tasks.map((task) => {
                const isDone = task.status === "Completed";
                const isUpdatingThis = pendingTaskId === task.id;
                return (
                  <div
                    key={task.id}
                    className={`${styles.checklistItem} ${
                      isDone ? styles.checklistItemCompleted : ""
                    }`.trim()}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      aria-pressed={isDone}
                      aria-label={
                        isDone
                          ? `Mark "${task.title}" as in progress`
                          : `Mark "${task.title}" as completed`
                      }
                      title="Toggle completion"
                      disabled={pendingTaskId !== null}
                      className={`${styles.checkToggle} ${
                        isDone ? styles.checkToggleChecked : ""
                      } member-toggle-task`.trim()}
                      onClick={() => onToggleTask(task)}
                    >
                      {isUpdatingThis ? (
                        <QrewIcon name="refresh" size={12} />
                      ) : isDone ? (
                        <QrewIcon name="check" size={12} />
                      ) : null}
                    </Button>

                    <div className={styles.checklistContent}>
                      <div className={styles.checklistTitle}>{task.title}</div>
                      <div className={styles.checklistMeta}>
                        <span>
                          Category: <strong>{task.category}</strong>
                        </span>
                        <span aria-hidden="true">•</span>
                        <span>
                          Due: <strong>{task.dueTime}</strong>
                        </span>
                      </div>
                    </div>

                    <Badge variant={getPriorityBadgeVariant(task.priority)}>{task.priority}</Badge>
                  </div>
                );
              })}
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
