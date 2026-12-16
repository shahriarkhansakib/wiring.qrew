"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useDeletePlatformUser,
  usePlatformRoles,
  usePlatformUsers,
  useUpdatePlatformUser,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  Grid,
  PageHeader,
  Section,
  Skeleton,
  Stack,
  StatCard,
} from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { PlatformUserDto } from "@/contracts";
import { CreatePlatformUserModal, EditPlatformUserModal } from "./PlatformAccessModals";
import { PlatformAccessTableSection } from "./PlatformAccessTableSection";
import { SAFETY_CONSTRAINTS, computePlatformAccessMetrics } from "./platform-access-helpers";
import styles from "./SuperAdminPlatformAccessView.module.css";
import { useTerms } from "@/lib/terms";

type PendingConfirmAction =
  | { type: "toggle-status"; user: PlatformUserDto }
  | { type: "delete"; user: PlatformUserDto };

export function SuperAdminPlatformAccessView() {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const usersQuery = usePlatformUsers();
  const rolesQuery = usePlatformRoles();
  const updateMutation = useUpdatePlatformUser();
  const deleteMutation = useDeletePlatformUser();

  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PlatformUserDto | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingConfirmAction | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const metrics = useMemo(() => computePlatformAccessMetrics(users), [users]);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setConfirmError(null);
    const { user, type } = pendingAction;

    try {
      if (type === "toggle-status") {
        const nextStatus = user.status === "active" ? "suspended" : "active";
        await updateMutation.mutateAsync({
          userId: user.id,
          body: { status: nextStatus },
        });
        showToast(
          nextStatus === "active" ? `Activated "${user.name}".` : `Suspended "${user.name}".`,
          "success"
        );
      } else {
        await deleteMutation.mutateAsync(user.id);
        showToast(`Removed administrator "${user.name}".`, "success");
      }
      setPendingAction(null);
    } catch (err) {
      if (isApiError(err) && err.isNotFound) {
        showToast("That administrator account no longer exists.", "info");
        setPendingAction(null);
        return;
      }
      setConfirmError(
        isApiError(err)
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not complete action."
      );
    }
  };

  const isMutatingConfirm = updateMutation.isPending || deleteMutation.isPending;

  return (
    <Stack gap="6">
      <PageHeader
        title="Platform Access"
        description="Create and manage platform administrator accounts, roles, and authentication security"
        actions={
          <Button variant="primary" onClick={() => setCreateOpen(true)}>
            <QrewIcon name="plus" />
            <span>Create Administrator</span>
          </Button>
        }
      />

      {usersQuery.isPending ? (
        <Stack gap="6" role="status" aria-live="polite" aria-busy="true">
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            {[0, 1, 2, 3].map((idx) => (
              <Skeleton key={idx} variant="rect" height="var(--space-16)" />
            ))}
          </Grid>
          <Skeleton variant="rect" height="calc(var(--space-16) * 4)" />
        </Stack>
      ) : usersQuery.isError && !usersQuery.data ? (
        isApiError(usersQuery.error) && usersQuery.error.isForbidden ? (
          <Alert
            variant="warning"
            title="You don't have access to platform administrators"
            description="Viewing platform accounts needs the platform.member.read permission. Ask a platform owner to grant it."
          />
        ) : (
          <Alert
            variant="danger"
            title="Couldn't load platform administrators"
            description={usersQuery.error.message}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void usersQuery.refetch()}
                loading={usersQuery.isFetching}
              >
                Retry
              </Button>
            }
          />
        )
      ) : (
        <>
          <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="4">
            <StatCard
              label="Total Administrators"
              value={metrics.totalCount}
              hint="Platform accounts"
              icon={<QrewIcon name="users" />}
            />
            <StatCard
              label="Super Admins"
              value={metrics.ownerCount}
              hint="Highest authority"
              icon={<QrewIcon name="shield" />}
            />
            <StatCard
              label="MFA Enrolled"
              value={metrics.mfaEnrolledCount}
              hint="100% — mandatory"
              icon={<QrewIcon name="check" />}
            />
            <StatCard
              label="Active Accounts"
              value={metrics.activeCount}
              hint={
                metrics.suspendedCount > 0
                  ? `${metrics.suspendedCount} suspended`
                  : "No suspensions"
              }
              icon={<QrewIcon name="activity" />}
            />
          </Grid>

          <PlatformAccessTableSection
            users={users}
            roles={roles}
            searchQuery={searchQuery}
            roleFilter={roleFilter}
            onSearchChange={setSearchQuery}
            onRoleFilterChange={setRoleFilter}
            onOpenCreate={() => setCreateOpen(true)}
            onOpenEdit={(user) => setEditingUser(user)}
            onToggleStatus={(user) => {
              setConfirmError(null);
              setPendingAction({ type: "toggle-status", user });
            }}
            onDelete={(user) => {
              setConfirmError(null);
              setPendingAction({ type: "delete", user });
            }}
          />
        </>
      )}

      <Section
        title="Safety Constraints"
        description="Non-negotiable platform rules"
        variant="surface"
      >
        <div className={styles.constraintsList}>
          {SAFETY_CONSTRAINTS.map((item) => (
            <div key={item.rule} className={styles.constraintRow}>
              <span className={styles.constraintRule}>{item.rule}</span>
              <Badge variant="danger">{item.status}</Badge>
            </div>
          ))}
        </div>
      </Section>

      {createOpen ? (
        <CreatePlatformUserModal open roles={roles} onClose={() => setCreateOpen(false)} />
      ) : null}

      {editingUser ? (
        <EditPlatformUserModal
          key={editingUser.id}
          user={editingUser}
          roles={roles}
          onClose={() => setEditingUser(null)}
        />
      ) : null}

      {pendingAction ? (
        <ConfirmDialog
          open
          onClose={() => {
            setConfirmError(null);
            setPendingAction(null);
          }}
          onConfirm={() => void handleConfirmAction()}
          loading={isMutatingConfirm}
          variant={
            pendingAction.type === "delete" || pendingAction.user.status === "active"
              ? "danger"
              : "default"
          }
          icon={pendingAction.type === "delete" ? "trash" : "alert"}
          title={
            pendingAction.type === "delete"
              ? `Remove ${pendingAction.user.name}?`
              : pendingAction.user.status === "active"
                ? `Suspend ${pendingAction.user.name}?`
                : `Activate ${pendingAction.user.name}?`
          }
          confirmLabel={
            pendingAction.type === "delete"
              ? "Remove Administrator"
              : pendingAction.user.status === "active"
                ? "Suspend Account"
                : "Activate Account"
          }
          description={
            <Stack gap="3">
              <span>
                {pendingAction.type === "delete"
                  ? `This permanently deletes "${pendingAction.user.name}" (${pendingAction.user.email}) and removes their ${terms.tenant} and ${terms.office} memberships.`
                  : pendingAction.user.status === "active"
                    ? `Suspending "${pendingAction.user.name}" blocks their platform access until re-activated.`
                    : `Re-activating "${pendingAction.user.name}" restores their "${pendingAction.user.platformRole}" platform access.`}
              </span>
              {confirmError ? (
                <Alert variant="danger" title="Action blocked" description={confirmError} />
              ) : null}
            </Stack>
          }
        />
      ) : null}
    </Stack>
  );
}
