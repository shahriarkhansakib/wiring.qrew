"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useAssignOfficeMember,
  useOfficeRoles,
  useTenantWorkspaceOffices,
  useUpdateOfficeAssignment,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, EmptyState, Select, Skeleton, Stack } from "@/components/ui";
import type { OfficeAssignmentDto, TenantMemberDto } from "@/contracts";
import { useTerms } from "@/lib/terms";

function OfficeAssignmentRow({
  tenantId,
  assignment,
}: {
  tenantId: string;
  assignment: OfficeAssignmentDto;
}) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const rolesQuery = useOfficeRoles(tenantId, assignment.officeId);
  const updateAssignment = useUpdateOfficeAssignment(tenantId, assignment.officeId);
  const roles = rolesQuery.data ?? [];

  const handleRoleChange = async (nextRoleId: string) => {
    try {
      await updateAssignment.mutateAsync({
        assignmentId: assignment.id,
        body: { roleId: nextRoleId },
      });
      showToast(`Updated ${terms.office} role in ${assignment.officeName}.`, "success");
    } catch (err) {
      showToast(isApiError(err) ? err.message : `Failed to update ${terms.office} role.`, "danger");
    }
  };

  const handleToggleRevoke = async () => {
    const nextStatus = assignment.status === "active" ? "revoked" : "active";
    try {
      await updateAssignment.mutateAsync({
        assignmentId: assignment.id,
        body: { status: nextStatus },
      });
      showToast(
        nextStatus === "revoked"
          ? `Revoked access to ${assignment.officeName}.`
          : `Restored access to ${assignment.officeName}.`,
        "success"
      );
    } catch (err) {
      showToast(isApiError(err) ? err.message : "Failed to update assignment.", "danger");
    }
  };

  return (
    <Stack direction="horizontal" justify="between" align="center" gap="2" wrap>
      <Stack direction="vertical" gap="0-5">
        <strong>{assignment.officeName}</strong>
        <Badge variant={assignment.status === "active" ? "success" : "neutral"}>
          {assignment.status}
        </Badge>
      </Stack>
      <Stack direction="horizontal" gap="2" align="center">
        <Select
          aria-label={`Role in ${assignment.officeName}`}
          size="sm"
          value={assignment.roleId}
          disabled={rolesQuery.isLoading || updateAssignment.isPending}
          options={
            roles.length === 0
              ? [{ value: assignment.roleId, label: assignment.roleName }]
              : roles.map((r) => ({ value: r.id, label: r.name }))
          }
          onChange={(e) => void handleRoleChange(e.target.value)}
        />
        <Button
          size="sm"
          variant={assignment.status === "active" ? "danger-soft" : "secondary"}
          loading={updateAssignment.isPending}
          onClick={() => void handleToggleRevoke()}
        >
          {assignment.status === "active" ? "Revoke" : "Restore"}
        </Button>
      </Stack>
    </Stack>
  );
}

function AssignNewOfficeForm({
  tenantId,
  member,
  availableOffices,
}: {
  tenantId: string;
  member: TenantMemberDto;
  availableOffices: ReadonlyArray<{ id: string; name: string; slug: string }>;
}) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const [selectedOfficeId, setSelectedOfficeId] = useState(availableOffices[0]?.id ?? "");
  const effectiveOfficeId = availableOffices.some((o) => o.id === selectedOfficeId)
    ? selectedOfficeId
    : (availableOffices[0]?.id ?? "");

  const officeRolesQuery = useOfficeRoles(tenantId, effectiveOfficeId);
  const assignMember = useAssignOfficeMember(tenantId, effectiveOfficeId);
  const officeRoles = useMemo(() => officeRolesQuery.data ?? [], [officeRolesQuery.data]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const effectiveRoleId = officeRoles.some((r) => r.id === selectedRoleId)
    ? selectedRoleId
    : (officeRoles[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  if (availableOffices.length === 0) {
    return null;
  }

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveOfficeId || !effectiveRoleId) return;
    setError(null);
    try {
      await assignMember.mutateAsync({
        membershipId: member.id,
        roleId: effectiveRoleId,
      });
      showToast(`Assigned ${member.name} to ${terms.office}.`, "success");
    } catch (err) {
      setError(isApiError(err) ? err.message : `Failed to assign ${terms.office} role.`);
    }
  };

  return (
    <form onSubmit={(e) => void handleAssign(e)}>
      <Stack direction="vertical" gap="3">
        {error ? <Alert variant="danger" title="Assignment failed" description={error} /> : null}
        <Select
          label={`Add to ${terms.Office}`}
          value={effectiveOfficeId}
          onChange={(e) => {
            setSelectedOfficeId(e.target.value);
            setSelectedRoleId("");
          }}
          options={availableOffices.map((o) => ({ value: o.id, label: `${o.name} (${o.slug})` }))}
        />
        <Select
          label={`${terms.Office} Role`}
          value={effectiveRoleId}
          disabled={officeRolesQuery.isLoading || officeRoles.length === 0}
          onChange={(e) => setSelectedRoleId(e.target.value)}
          options={officeRoles.map((r) => ({ value: r.id, label: r.name }))}
        />
        <Button
          type="submit"
          size="sm"
          variant="primary"
          loading={assignMember.isPending}
          disabled={!effectiveOfficeId || !effectiveRoleId}
        >
          Assign {terms.Office} Role
        </Button>
      </Stack>
    </form>
  );
}

export function ManageOfficeAssignmentsModalContent({
  tenantId,
  member,
  onClose,
}: {
  tenantId: string;
  member: TenantMemberDto;
  onClose: () => void;
}) {
  const terms = useTerms();
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const activeOffices = useMemo(
    () => (officesQuery.data ?? []).filter((o) => o.status === "active"),
    [officesQuery.data]
  );
  const assignedOfficeIds = useMemo(
    () => new Set(member.officeAssignments.map((a) => a.officeId)),
    [member.officeAssignments]
  );
  const availableOffices = useMemo(
    () => activeOffices.filter((o) => !assignedOfficeIds.has(o.id)),
    [activeOffices, assignedOfficeIds]
  );

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="4">
          {member.officeAssignments.length === 0 ? (
            <EmptyState
              size="sm"
              title={`No ${terms.office} assignments`}
              description={`Assign this ${terms.member} to one or more ${terms.offices} below.`}
            />
          ) : (
            <Stack direction="vertical" gap="2-5">
              {member.officeAssignments.map((assignment) => (
                <OfficeAssignmentRow
                  key={assignment.id}
                  tenantId={tenantId}
                  assignment={assignment}
                />
              ))}
            </Stack>
          )}

          {officesQuery.isLoading ? (
            <Skeleton height="44px" />
          ) : (
            <AssignNewOfficeForm
              tenantId={tenantId}
              member={member}
              availableOffices={availableOffices}
            />
          )}
        </Stack>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      </div>
    </>
  );
}
