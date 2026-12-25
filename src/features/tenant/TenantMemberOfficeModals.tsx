"use client";

import React, { useMemo, useState } from "react";
import {
  API_MODE,
  useInviteTenantMember,
  useOfficeRoles,
  usePlatformTenantDomains,
  useTenantRoles,
  useTenantWorkspaceOffices,
  useUpdateTenantMembershipRole,
  isApiError,
} from "@/api";
import { useAccess } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Select, Skeleton, Stack } from "@/components/ui";
import type { TenantMemberDto } from "@/contracts";
import { extractFieldErrors } from "./tenant-workspace-utils";
import { hasOfficeAccess } from "@/lib/access";
import { roleSelectState } from "@/lib/role-options";
import { useTerms } from "@/lib/terms";

export function InviteTenantMemberModalContent({
  tenantId,
  tenantName,
  onCancel,
}: {
  tenantId: string;
  tenantName: string;
  onCancel: () => void;
}) {
  const terms = useTerms();
  const { showToast, closeModal } = useUiFeedback();
  const rolesQuery = useTenantRoles(tenantId);
  const officesQuery = useTenantWorkspaceOffices(tenantId);
  const domainsQuery = usePlatformTenantDomains(tenantId, { enabled: API_MODE !== "http" });
  const inviteMutation = useInviteTenantMember(tenantId);

  const tenantRoles = useMemo(
    () => (rolesQuery.data ?? []).filter((r) => r.scopeType === "tenant"),
    [rolesQuery.data]
  );
  // Never Tenant Owner. Only an office's own invitation may come without a tenant role.
  const invitableRoles = tenantRoles.filter((r) => !r.isSystem);
  const activeOffices = useMemo(
    () => (officesQuery.data ?? []).filter((o) => o.status === "active"),
    [officesQuery.data]
  );

  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [officeId, setOfficeId] = useState("");
  const [officeRoleId, setOfficeRoleId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const { snapshot } = useAccess();
  // An office's roles are office data: only someone who can enter it may list them.
  const canListOfficeRoles = hasOfficeAccess(snapshot, officeId);
  const officeRolesQuery = useOfficeRoles(tenantId, canListOfficeRoles ? officeId : "");
  const officeRoles = useMemo(() => officeRolesQuery.data ?? [], [officeRolesQuery.data]);


  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setFieldErrors({ email: "Email address is required." });
      return;
    }
    if (!roleId) {
      setFieldErrors({ roleId: `Choose a ${terms.tenant} role.` });
      return;
    }
    setFieldErrors({});
    setFormError(null);
    try {
      await inviteMutation.mutateAsync({
        email: cleanEmail,
        roleId,
        ...(officeId ? { officeId } : {}),
        ...(officeId && officeRoleId ? { officeRoleId } : {}),
      });
      closeModal();
      showToast(`Invitation sent to ${cleanEmail} for ${tenantName}.`, "success");
    } catch (err) {
      const mapped = extractFieldErrors(
        err,
        ["email", "roleId", "officeId", "officeRoleId"],
        "Failed to send invitation."
      );
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  if (rolesQuery.isLoading || officesQuery.isLoading) {
    return (
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          <Skeleton height="44px" />
          <Skeleton height="44px" />
        </Stack>
      </div>
    );
  }

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-invite-member-form" onSubmit={(e) => void handleSubmit(e)}>
          <Stack direction="vertical" gap="3">
            {API_MODE !== "http" && domainsQuery.data && !domainsQuery.data.inviteReadiness.ready ? (
              <Alert
                variant="warning"
                title="Custom address or email sender not ready"
                description="Invitations will use the default Qrew address or sender until your custom address is active and email sending is verified."
              />
            ) : null}
            {formError ? (
              <Alert variant="danger" title="Could not send invitation" description={formError} />
            ) : null}

            <Input
              label="Staff Email"
              type="email"
              required
              placeholder="e.g. staff@company.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFieldErrors((prev) => ({ ...prev, email: "" }));
                setFormError(null);
              }}
              error={fieldErrors.email}
            />

            <Select
              label={`${terms.Tenant} Role`}
              required
              value={roleId}
              disabled={invitableRoles.length === 0}
              hint={
                invitableRoles.length === 0 && rolesQuery.isSuccess
                  ? `Create a ${terms.tenant} role first. An ${terms.office} can invite its own people without one.`
                  : undefined
              }
              onChange={(e) => {
                setRoleId(e.target.value);
                setFieldErrors((prev) => ({ ...prev, roleId: "" }));
              }}
              options={[
                { value: "", label: "Choose a role" },
                ...invitableRoles.map((r) => ({ value: r.id, label: r.name })),
              ]}
              error={fieldErrors.roleId || (rolesQuery.isError ? "Could not load the roles." : undefined)}
            />

            <Select
              label={`Assign to ${terms.Office} (optional)`}
              value={officeId}
              onChange={(e) => {
                setOfficeId(e.target.value);
                setOfficeRoleId("");
                setFieldErrors((prev) => ({ ...prev, officeId: "" }));
              }}
              options={[
                { value: "", label: "-- No initial office assignment --" },
                ...activeOffices.map((o) => ({ value: o.id, label: `${o.name} (${o.slug})` })),
              ]}
              error={fieldErrors.officeId}
            />

            {officeId ? (
              <Select
                label={`${terms.Office} Role`}
                value={officeRoleId}
                disabled={!canListOfficeRoles || officeRolesQuery.isLoading}
                onChange={(e) => {
                  setOfficeRoleId(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, officeRoleId: "" }));
                }}
                options={
                  officeRolesQuery.isLoading
                    ? [{ value: "", label: `Loading ${terms.office} roles...` }]
                    : roleSelectState(officeRoles).options
                }
                hint={
                  canListOfficeRoles
                    ? undefined
                    : `You are not assigned to this ${terms.office}, so the invitation gives no ${terms.office} role.`
                }
                error={fieldErrors.officeRoleId}
              />
            ) : null}
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={inviteMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-invite-member-form"
          variant="primary"
          loading={inviteMutation.isPending}
        >
          Send Invitation
        </Button>
      </div>
    </>
  );
}

export function ChangeTenantRoleModalContent({
  tenantId,
  member,
  onCancel,
}: {
  tenantId: string;
  member: TenantMemberDto;
  onCancel: () => void;
}) {
  const terms = useTerms();
  const { showToast, closeModal } = useUiFeedback();
  const rolesQuery = useTenantRoles(tenantId);
  const updateRole = useUpdateTenantMembershipRole(tenantId);

  const tenantRoles = useMemo(
    () => (rolesQuery.data ?? []).filter((r) => r.scopeType === "tenant"),
    [rolesQuery.data]
  );
  const [roleId, setRoleId] = useState(member.roleId ?? "");
  const roleState = roleSelectState(tenantRoles, member.roleId, member.roleName);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    try {
      await updateRole.mutateAsync({
        membershipId: member.id,
        body: { roleId: roleId || null },
      });
      closeModal();
      showToast(`Updated role for ${member.name}.`, "success");
    } catch (err) {
      setFormError(isApiError(err) ? err.message : `Failed to update ${terms.member} role.`);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-change-role-form" onSubmit={(e) => void handleSave(e)}>
          <Stack direction="vertical" gap="3">
            {formError ? (
              <Alert variant="danger" title="Role update failed" description={formError} />
            ) : null}
            <Input label={terms.Member} value={`${member.name} (${member.email})`} readOnly disabled />
            {rolesQuery.isLoading ? (
              <Skeleton height="44px" />
            ) : (
              <Select
                label={`${terms.Tenant} Role`}
                value={roleId}
                disabled={roleState.isOwner}
                onChange={(e) => setRoleId(e.target.value)}
                options={roleState.options}
              />
            )}
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={updateRole.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-change-role-form"
          variant="primary"
          loading={updateRole.isPending}
          disabled={rolesQuery.isLoading || roleState.isOwner || roleId === (member.roleId ?? "")}
        >
          Update Role
        </Button>
      </div>
    </>
  );
}
