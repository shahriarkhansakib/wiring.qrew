"use client";

import React from "react";
import { isApiError } from "@/api";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  EmptyState,
  RoleBadge,
  Section,
  Skeleton,
} from "@/components/ui";
import type { TenantInvitationDto } from "@/contracts";
import { formatIsoDate, formatLifecycleLabel } from "./tenant-workspace-utils";
import styles from "./TenantMembersView.module.css";
import { useTerms } from "@/lib/terms";

const INVITATION_STATUS_VARIANT: Record<TenantInvitationDto["status"], BadgeVariant> = {
  accepted: "success",
  pending: "neutral",
  expired: "danger",
  revoked: "danger",
};

export function TenantInvitationsSection({
  invitations,
  isLoading,
  isError,
  error,
  canRevokeInvite,
  onRevokeInvitation,
}: {
  invitations: readonly TenantInvitationDto[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  canRevokeInvite: boolean;
  onRevokeInvitation: (inv: TenantInvitationDto) => void;
}) {
  const terms = useTerms();
  return (
    <Section variant="surface" title="Invitations">
      {isLoading ? (
        <Skeleton height="96px" />
      ) : isError ? (
        <Alert
          variant="danger"
          title="Unable to load invitations"
          description={isApiError(error) ? error.message : "Failed to load invitations."}
        />
      ) : invitations.length === 0 ? (
        <EmptyState
          size="sm"
          title="No invitations"
          description="Pending and past staff invitations appear here."
        />
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">{terms.Tenant} Role</th>
                <th scope="col">{terms.Office}</th>
                <th scope="col">Status</th>
                <th scope="col">Expires</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {invitations.map((inv) => (
                <tr key={inv.id}>
                  <td>{inv.email}</td>
                  <td>
                    <RoleBadge roleName={inv.roleName} level="tenant" />
                  </td>
                  <td>
                    {inv.officeName
                      ? `${inv.officeName}${inv.officeRoleKey ? ` (${inv.officeRoleKey})` : ""}`
                      : "—"}
                  </td>
                  <td>
                    <Badge variant={INVITATION_STATUS_VARIANT[inv.status]} dot>
                      {formatLifecycleLabel(inv.status)}
                    </Badge>
                  </td>
                  <td>{formatIsoDate(inv.expiresAt)}</td>
                  <td>
                    {inv.status === "pending" && canRevokeInvite ? (
                      <Button
                        variant="danger-soft"
                        size="sm"
                        onClick={() => onRevokeInvitation(inv)}
                      >
                        Revoke
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
