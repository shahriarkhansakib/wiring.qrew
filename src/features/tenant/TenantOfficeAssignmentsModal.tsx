"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useAddTenantMemberToOffice,
  useAssignableOfficeRoles,
  useOfficeRoles,
  useTenantMembers,
  useTenantWorkspaceOffices,
  useUpdateOfficeAssignment,
} from "@/api";
import { useAccess, useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Badge, Button, EmptyState, Select, Skeleton, Stack } from "@/components/ui";
import type { OfficeAssignmentDto, TenantMemberDto } from "@/contracts";
import { hasOfficeAccess } from "@/lib/access";
import { OFFICE_OWNER_ROLE } from "@/lib/built-in-roles";
import { NO_ROLE_LABEL, roleSelectState } from "@/lib/role-options";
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
  const { snapshot } = useAccess();
  const canEnter = hasOfficeAccess(snapshot, assignment.officeId);
  const rolesQuery = useOfficeRoles(tenantId, canEnter ? assignment.officeId : "");
  const updateAssignment = useUpdateOfficeAssignment(tenantId, assignment.officeId);
  const roles = rolesQuery.data ?? [];
  const roleState = roleSelectState(roles, assignment.roleId, assignment.roleName);
  const isOwner = assignment.roleKey === OFFICE_OWNER_ROLE.key;

  const handleRoleChange = async (nextRoleId: string) => {
    try {
      await updateAssignment.mutateAsync({
        assignmentId: assignment.id,
        body: { roleId: nextRoleId || null },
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
          value={assignment.roleId ?? ""}
          disabled={!canEnter || rolesQuery.isLoading || updateAssignment.isPending || isOwner}
          options={
            roles.length === 0
              ? [{ value: assignment.roleId ?? "", label: assignment.roleName ?? NO_ROLE_LABEL }]
              : roleState.options
          }
          onChange={(e) => void handleRoleChange(e.target.value)}
        />
        {isOwner ? null : (
          <Button
            size="sm"
            variant={assignment.status === "active" ? "danger-soft" : "secondary"}
            loading={updateAssignment.isPending}
            disabled={!canEnter}
            onClick={() => void handleToggleRevoke()}
          >
            {assignment.status === "active" ? "Revoke" : "Restore"}
          </Button>
        )}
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
  const [selectedOfficeId, setSelectedOfficeId] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const effectiveOfficeId = availableOffices.some((o) => o.id === selectedOfficeId)
    ? selectedOfficeId
    : (availableOffices[0]?.id ?? "");

  const rolesQuery = useAssignableOfficeRoles(tenantId, effectiveOfficeId);
  const addMember = useAddTenantMemberToOffice(tenantId, effectiveOfficeId);
  const roles = rolesQuery.data ?? [];
  const roleId = roles.find((r) => r.id === selectedRoleId)?.id ?? roles[0]?.id ?? "";

  if (availableOffices.length === 0) {
    return null;
  }

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveOfficeId || !roleId) return;
    setError(null);
    try {
      await addMember.mutateAsync({ membershipId: member.id, roleId });
      showToast(`Added ${member.name} to the ${terms.office}.`, "success");
    } catch (err) {
      setError(isApiError(err) ? err.message : `Failed to add to the ${terms.office}.`);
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
            setError(null);
          }}
          options={availableOffices.map((o) => ({ value: o.id, label: `${o.name} (${o.slug})` }))}
        />
        {rolesQuery.isError ? (
          <Alert
            variant="danger"
            title="Unable to load roles"
            description={
              isApiError(rolesQuery.error) ? rolesQuery.error.message : "Could not load roles."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void rolesQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : rolesQuery.isLoading ? (
          <Skeleton height="44px" />
        ) : roles.length === 0 ? (
          <Alert
            variant="info"
            title="No roles to give"
            description={`Someone in this ${terms.office} has to create one in ${terms.Office} Admin. Assign an owner first if it has none.`}
          />
        ) : (
          <Select
            label={`${terms.Office} Role`}
            value={roleId}
            onChange={(e) => setSelectedRoleId(e.target.value)}
            options={roles.map((r) => ({ value: r.id, label: r.name }))}
          />
        )}
        <Button
          type="submit"
          size="sm"
          variant="primary"
          loading={addMember.isPending}
          disabled={!roleId}
        >
          Add to {terms.Office}
        </Button>
      </Stack>
    </form>
  );
}

export function ManageOfficeAssignmentsModalContent({
  tenantId,
  member: openedFor,
  onClose,
}: {
  tenantId: string;
  member: TenantMemberDto;
  onClose: () => void;
}) {
  const terms = useTerms();
  const tenantScope = useMemo(() => ({ type: "tenant" as const, tenantId }), [tenantId]);
  const canAddToOffice = useCan("tenant.office.member.assign", tenantScope).allowed;
  // The modal keeps the row it was opened with; read the live one so changes show at once.
  const membersQuery = useTenantMembers(tenantId);
  const member = membersQuery.data?.find((m) => m.id === openedFor.id) ?? openedFor;
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const availableOffices = useMemo(() => {
    const joined = new Set(
      member.officeAssignments.filter((a) => a.status === "active").map((a) => a.officeId)
    );
    return (officesQuery.data ?? []).filter((o) => o.status === "active" && !joined.has(o.id));
  }, [officesQuery.data, member.officeAssignments]);

  return (
    <>
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="4">
          {member.officeAssignments.length === 0 ? (
            <EmptyState
              size="sm"
              title={`No ${terms.office} assignments`}
              description={`This ${terms.member} is not in any ${terms.office} yet.`}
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

          <Alert
            variant="info"
            title={`Changing roles needs ${terms.office} access`}
            description={`You can change or revoke roles only in the ${terms.offices} you are assigned to.`}
          />

          {!canAddToOffice ? null : officesQuery.isLoading ? (
            <Skeleton height="44px" />
          ) : officesQuery.isError ? (
            <Alert
              variant="danger"
              title={`Unable to load ${terms.offices}`}
              description={
                isApiError(officesQuery.error)
                  ? officesQuery.error.message
                  : `Could not load ${terms.offices}.`
              }
              action={
                <Button size="sm" variant="secondary" onClick={() => void officesQuery.refetch()}>
                  Retry
                </Button>
              }
            />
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
