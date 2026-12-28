"use client";

import React from "react";
import { isApiError } from "@/api";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  DataTable,
  type DataTableColumn,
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
  const columns: DataTableColumn<TenantInvitationDto>[] = [
    {
      key: "email",
      header: "Email",
      render: (inv) => <span className={styles.email}>{inv.email}</span>,
    },
    {
      key: "roleName",
      header: `${terms.Tenant} Role`,
      noWrap: true,
      render: (inv) => <RoleBadge roleName={inv.roleName} level="tenant" />,
    },
    {
      key: "officeName",
      header: terms.Office,
      render: (inv) =>
        inv.officeName
          ? `${inv.officeName}${inv.officeRoleKey ? ` (${inv.officeRoleKey})` : ""}`
          : "—",
    },
    {
      key: "status",
      header: "Status",
      noWrap: true,
      render: (inv) => (
        <Badge variant={INVITATION_STATUS_VARIANT[inv.status]} dot>
          {formatLifecycleLabel(inv.status)}
        </Badge>
      ),
    },
    {
      key: "expiresAt",
      header: "Expires",
      noWrap: true,
      render: (inv) => formatIsoDate(inv.expiresAt),
    },
    {
      key: "actions",
      header: "Actions",
      render: (inv) =>
        inv.status === "pending" && canRevokeInvite ? (
          <Button variant="danger-soft" size="sm" onClick={() => onRevokeInvitation(inv)}>
            Revoke
          </Button>
        ) : null,
    },
  ];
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
      ) : (
        <DataTable
          columns={columns}
          rows={invitations}
          rowKey={(inv) => inv.id}
          ariaLabel="Invitations"
          emptyTitle="No invitations"
          emptyDescription="Pending and past staff invitations appear here."
        />
      )}
    </Section>
  );
}
