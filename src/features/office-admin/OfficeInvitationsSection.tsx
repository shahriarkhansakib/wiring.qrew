"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreateOfficeInvitation,
  useOfficeInvitations,
  useRevokeOfficeInvitation,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  EmptyState,
  Input,
  QrewIcon,
  Section,
  Select,
  Skeleton,
} from "@/components/ui";
import type { RoleDto, TenantInvitationDto } from "@/contracts";
import { NO_ROLE_LABEL, roleSelectState } from "@/lib/role-options";
import { useTerms } from "@/lib/terms";
import styles from "./OfficeInvitationsSection.module.css";

const INVITATION_STATUS_VARIANT: Record<TenantInvitationDto["status"], BadgeVariant> = {
  accepted: "success",
  pending: "neutral",
  expired: "warning",
  revoked: "danger",
};

function formatStatusLabel(status: TenantInvitationDto["status"]): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatExpiry(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getEffectiveStatus(inv: TenantInvitationDto): TenantInvitationDto["status"] {
  if (inv.status === "pending" && Date.parse(inv.expiresAt) <= Date.now()) {
    return "expired";
  }
  return inv.status;
}

export interface OfficeInvitationsSectionProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly roles: readonly RoleDto[];
  readonly canAddMember: boolean;
}

export function OfficeInvitationsSection({
  tenantId,
  officeId,
  roles,
  canAddMember,
}: OfficeInvitationsSectionProps) {
  const t = useTerms();
  const { showToast } = useUiFeedback();

  const invitationsQuery = useOfficeInvitations(tenantId, officeId);
  const createInvitation = useCreateOfficeInvitation(tenantId, officeId);
  const revokeInvitation = useRevokeOfficeInvitation(tenantId, officeId);

  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const roleNameById = useMemo(() => new Map(roles.map((r) => [r.id, r.name])), [roles]);
  const roleOptions = useMemo(() => roleSelectState(roles).options, [roles]);
  const invitations = invitationsQuery.data ?? [];
  const isBusy = createInvitation.isPending || revokeInvitation.isPending;

  async function handleInvite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !canAddMember) return;
    setActionError(null);
    try {
      await createInvitation.mutateAsync({
        email: trimmedEmail,
        roleId: roleId || null,
      });
      setEmail("");
      setRoleId("");
      showToast(`Sent invitation to ${trimmedEmail}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : "Could not send invitation.";
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  async function handleRevoke(inv: TenantInvitationDto) {
    if (!canAddMember) return;
    setActionError(null);
    try {
      await revokeInvitation.mutateAsync(inv.id);
      showToast(`Revoked invitation for ${inv.email}`, "success");
    } catch (err) {
      const msg = isApiError(err) ? err.message : "Could not revoke invitation.";
      setActionError(msg);
      showToast(msg, "danger");
    }
  }

  return (
    <Section
      variant="surface"
      title={`Invitations${invitationsQuery.data ? ` (${invitations.length})` : ""}`}
      description={`Invite someone by email to join only this ${t.office}.`}
    >
      {actionError ? (
        <Alert variant="danger" title="Invitation action failed" description={actionError} />
      ) : null}

      {canAddMember ? (
        <form onSubmit={(e) => void handleInvite(e)} className={styles.inviteForm}>
          <Input
            id="office-invite-email"
            type="email"
            label="Email address"
            placeholder="name@company.com"
            value={email}
            required
            disabled={isBusy}
            onChange={(e) => {
              setEmail(e.target.value);
              if (actionError) setActionError(null);
            }}
          />
          <Select
            label={`${t.Office} Role (optional)`}
            value={roleId}
            disabled={isBusy}
            options={roleOptions}
            onChange={(e) => setRoleId(e.target.value)}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={!email.trim()}
            loading={createInvitation.isPending}
          >
            <QrewIcon name="plus" size={14} />
            <span>Send invite</span>
          </Button>
        </form>
      ) : null}

      {invitationsQuery.isLoading ? (
        <Skeleton height="96px" />
      ) : invitationsQuery.isError ? (
        <Alert
          variant={
            isApiError(invitationsQuery.error) && invitationsQuery.error.status === 403
              ? "warning"
              : "danger"
          }
          title="Unable to load invitations"
          description={
            isApiError(invitationsQuery.error)
              ? invitationsQuery.error.message
              : "Could not load invitations."
          }
          action={
            isApiError(invitationsQuery.error) && invitationsQuery.error.status === 403 ? undefined : (
              <Button size="sm" variant="secondary" onClick={() => void invitationsQuery.refetch()}>
                Retry
              </Button>
            )
          }
        />
      ) : invitations.length === 0 ? (
        <EmptyState
          size="sm"
          icon="users"
          title="No invitations yet"
          description={`Pending and past invitations for this ${t.office} appear here.`}
        />
      ) : (
        <div className={styles.inviteList}>
          {invitations.map((inv) => {
            const effectiveStatus = getEffectiveStatus(inv);
            const roleLabel =
              (inv.officeRoleId ? roleNameById.get(inv.officeRoleId) : undefined) ??
              inv.officeRoleKey ??
              NO_ROLE_LABEL;

            return (
              <div key={inv.id} className={styles.inviteRow}>
                <div className={styles.inviteMeta}>
                  <span className={styles.inviteEmail}>{inv.email}</span>
                  <span className={styles.inviteSub}>
                    {effectiveStatus === "accepted"
                      ? "Accepted"
                      : `Expires ${formatExpiry(inv.expiresAt)}`}
                  </span>
                </div>
                <div className={styles.inviteActions}>
                  <Badge variant="neutral">{roleLabel}</Badge>
                  <Badge variant={INVITATION_STATUS_VARIANT[effectiveStatus]} dot>
                    {formatStatusLabel(effectiveStatus)}
                  </Badge>
                  {inv.status === "pending" && effectiveStatus === "pending" && canAddMember ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger-soft"
                      disabled={isBusy}
                      onClick={() => void handleRevoke(inv)}
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
