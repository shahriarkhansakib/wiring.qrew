"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useMemberActivities,
  useMemberTasks,
  useMemberWorkspace,
  useUpdateMemberTaskStatus,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Button,
  Card,
  CardContent,
  EmptyState,
  Skeleton,
  Stack,
} from "@/components/ui";
import type { MemberTaskDto } from "@/contracts";
import { MemberChecklistSection } from "./components/MemberChecklistSection";
import { MemberHero } from "./components/MemberHero";
import { MemberSidebarSections } from "./components/MemberSidebarSections";
import { extractMemberActionError, getNextTaskStatus } from "./lib/member-helpers";
import styles from "./Member.module.css";
import { CreateMemberTaskModal } from "./MemberModals";
import { useTerms, withArticle } from "@/lib/terms";

function MemberWorkspaceSkeleton() {
  const terms = useTerms();
  return (
    <Stack gap="5" className={styles.page} role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading {terms.member} workspace…</span>
      <Card>
        <CardContent>
          <div className={styles.heroRow}>
            <div className={styles.heroIdentity}>
              <Skeleton variant="circle" width="var(--space-12)" height="var(--space-12)" />
              <Stack gap="2">
                <Skeleton width="var(--space-16)" />
                <Skeleton width="180px" height="var(--space-6)" />
              </Stack>
            </div>
            <Skeleton width="160px" height="var(--space-10)" />
          </div>
        </CardContent>
      </Card>
      <div className={styles.workspaceGrid}>
        <Card>
          <CardContent>
            <Stack gap="3">
              <Skeleton width="40%" height="var(--space-5)" />
              <Skeleton variant="rect" height="var(--space-12)" />
              <Skeleton variant="rect" height="var(--space-12)" />
            </Stack>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <Stack gap="3">
              <Skeleton width="50%" height="var(--space-5)" />
              <Skeleton variant="rect" height="var(--space-16)" />
            </Stack>
          </CardContent>
        </Card>
      </div>
    </Stack>
  );
}

/** Daily Member operational workspace backed by `@/api` hooks and MSW contracts. */
export function MemberView({ userId }: { userId: string }) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const [createOpen, setCreateOpen] = useState(false);
  const [createModalKey, setCreateModalKey] = useState(0);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);

  const workspaceQuery = useMemberWorkspace(userId);
  const workspace = workspaceQuery.data ?? null;
  const hasAssignment = Boolean(workspace?.assignment && workspace.office && workspace.tenant);

  const tasksQuery = useMemberTasks(userId, hasAssignment);
  const activitiesQuery = useMemberActivities(userId, hasAssignment);
  const updateTaskMutation = useUpdateMemberTaskStatus(userId);

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const activities = useMemo(() => activitiesQuery.data ?? [], [activitiesQuery.data]);

  if (workspaceQuery.isPending) {
    return <MemberWorkspaceSkeleton />;
  }

  const workspaceError = extractMemberActionError(workspaceQuery.error);
  if (workspaceError && !workspace) {
    if (workspaceError.isForbidden) {
      return (
        <Stack gap="4" className={styles.page}>
          <Alert
            variant="warning"
            title={`You don't have access to this ${terms.member} workspace`}
            description="Viewing this workspace requires the office.workspace.read permission."
          />
        </Stack>
      );
    }
    return (
      <Stack gap="4" className={styles.page}>
        <Alert
          variant="danger"
          title={workspaceError.isNotFound ? `${terms.Member} not found` : `Couldn't load ${terms.member} workspace`}
          description={workspaceError.message}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void workspaceQuery.refetch()}
              loading={workspaceQuery.isFetching}
            >
              Retry
            </Button>
          }
        />
      </Stack>
    );
  }

  if (!workspace) {
    return null;
  }

  if (!hasAssignment) {
    return (
      <Stack gap="4" className={styles.page}>
        <EmptyState
          icon="users"
          title={`No ${terms.office} assignment`}
          description={`${workspace.member.name} is not assigned to ${withArticle(terms.office)}, so there is no schedule or task list.`}
        />
      </Stack>
    );
  }

  const deptId = workspace.assignment?.department?.id ?? "";

  const handleOpenAddDuty = () => {
    if (!deptId) return;
    if (updateTaskMutation.error) updateTaskMutation.reset();
    setCreateModalKey((prev) => prev + 1);
    setCreateOpen(true);
  };

  const handleToggleTask = async (task: MemberTaskDto) => {
    setPendingTaskId(task.id);
    try {
      const updated = await updateTaskMutation.mutateAsync({
        taskId: task.id,
        body: {
          status: getNextTaskStatus(task.status),
          expectedStatus: task.status,
        },
      });
      showToast(`Task "${updated.title}" marked as ${updated.status}.`, "success");
    } catch (err) {
      if (isApiError(err) && err.isNotFound) {
        showToast("That duty no longer exists. Refreshing checklist.", "danger");
        void tasksQuery.refetch();
        void activitiesQuery.refetch();
      }
    } finally {
      setPendingTaskId(null);
    }
  };

  return (
    <Stack gap="5" className={styles.page}>
      <MemberHero workspace={workspace} />

      <div className={styles.workspaceGrid}>
        <MemberChecklistSection
          tasks={tasks}
          hasDepartment={Boolean(deptId)}
          isLoading={tasksQuery.isPending}
          isFetching={tasksQuery.isFetching}
          queryError={tasksQuery.error}
          mutationError={updateTaskMutation.error}
          pendingTaskId={pendingTaskId}
          onAddDuty={handleOpenAddDuty}
          onToggleTask={handleToggleTask}
          onRetry={() => {
            void tasksQuery.refetch();
            void activitiesQuery.refetch();
          }}
          onDismissMutationError={() => updateTaskMutation.reset()}
        />

        <MemberSidebarSections
          workspace={workspace}
          activities={activities}
          isLoadingActivities={activitiesQuery.isPending}
          isFetchingActivities={activitiesQuery.isFetching}
          activitiesError={activitiesQuery.error}
          onRetryActivities={() => void activitiesQuery.refetch()}
        />
      </div>

      {deptId ? (
        <CreateMemberTaskModal
          key={createModalKey}
          open={createOpen}
          userId={workspace.member.id}
          deptId={deptId}
          onClose={() => setCreateOpen(false)}
          onMissingContext={() => {
            void workspaceQuery.refetch();
            void tasksQuery.refetch();
          }}
        />
      ) : null}
    </Stack>
  );
}
