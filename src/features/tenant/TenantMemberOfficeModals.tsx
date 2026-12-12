"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useAddTenantMember,
  useTenantMembers,
  useUpdateTenantMemberRole,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Select, Skeleton, Stack } from "@/components/ui";
import { buildRoleSelectOptions, extractFieldErrors } from "./tenant-workspace-utils";
import styles from "./TenantMemberOfficeModals.module.css";

export function AddTenantMemberModalContent({
  tenantId,
  tenantName,
  onCancel,
}: {
  tenantId: string;
  tenantName: string;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const membersQuery = useTenantMembers(tenantId);
  const addMember = useAddTenantMember(tenantId);

  const [selectedUserId, setSelectedUserId] = useState("");
  const [customName, setCustomName] = useState("");
  const [customEmail, setCustomEmail] = useState("");
  const [tenantRole, setTenantRole] = useState("Tenant Member");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const candidateUsers = useMemo(
    () => membersQuery.data?.candidateUsers ?? [],
    [membersQuery.data?.candidateUsers]
  );
  const assignableRoles = useMemo(
    () => membersQuery.data?.assignableRoles ?? [],
    [membersQuery.data?.assignableRoles]
  );

  const selectedUser = candidateUsers.find((u) => u.id === selectedUserId);
  const isPlatformOwner = selectedUser?.platformRole === "Platform Owner";

  const candidateOptions = useMemo(
    () => [
      { value: "", label: "-- Choose User (or type email below) --" },
      ...candidateUsers.map((u) => ({
        value: u.id,
        label: `${u.name} (${u.email}) [${u.platformRole}]`,
      })),
    ],
    [candidateUsers]
  );

  const roleOptions = useMemo(
    () => buildRoleSelectOptions(assignableRoles, isPlatformOwner),
    [assignableRoles, isPlatformOwner]
  );

  const handleUserChange = (nextId: string) => {
    setSelectedUserId(nextId);
    if (nextId) {
      setCustomName("");
      setCustomEmail("");
    }
    setFormError(null);
    setFieldErrors({});
    const nextUser = candidateUsers.find((u) => u.id === nextId);
    if (nextUser?.platformRole === "Platform Owner" && tenantRole === "Tenant Admin") {
      setTenantRole("Tenant Member");
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedUserId && !customEmail.trim()) {
      setFormError("Please select an existing user or enter a valid email.");
      return;
    }

    setFormError(null);
    setFieldErrors({});
    try {
      const payload = selectedUserId
        ? { userId: selectedUserId, tenantRole }
        : {
            name: customName.trim() || undefined,
            email: customEmail.trim() || undefined,
            tenantRole,
          };
      await addMember.mutateAsync(payload);
      closeModal();
      showToast(`Member added to ${tenantName}!`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404 && err.code === "TENANT_NOT_FOUND") {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(
        err,
        ["email", "name", "tenantRole", "userId"],
        "Failed to add member."
      );
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  if (membersQuery.isLoading) {
    return (
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          <Skeleton height="60px" />
          <Skeleton height="44px" />
          <Skeleton height="44px" />
        </Stack>
      </div>
    );
  }

  if (membersQuery.isError) {
    return (
      <>
        <div className="modal-body" id="modal-body">
          <Alert
            variant="danger"
            title="Unable to load assignable roles"
            description={
              isApiError(membersQuery.error)
                ? membersQuery.error.message
                : "Could not load member options."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void membersQuery.refetch()}>
                Retry
              </Button>
            }
          />
        </div>
        <div className="modal-footer">
          <Button variant="secondary" onClick={onCancel}>
            Close
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-add-member-form" onSubmit={(e) => void handleSubmit(e)}>
          <Stack direction="vertical" gap="3">
            <Alert
              variant="info"
              title="Access Rule"
              description="A Platform Owner cannot be assigned as a Tenant Admin. Platform governance remains decoupled from tenant administration."
            />

            {formError ? (
              <Alert variant="danger" title="Could not add member" description={formError} />
            ) : null}

            <Select
              label="Select Existing Platform User"
              value={selectedUserId}
              onChange={(e) => handleUserChange(e.target.value)}
              options={candidateOptions}
              error={fieldErrors.userId}
            />

            <div className={styles.divider}>— OR INVITE NEW USER —</div>

            <Input
              label="New User Name"
              placeholder="e.g. Asif Mahmud"
              value={customName}
              disabled={Boolean(selectedUserId)}
              onChange={(e) => {
                setCustomName(e.target.value);
                setFormError(null);
              }}
              error={fieldErrors.name}
            />

            <Input
              label="New User Email"
              type="email"
              placeholder="e.g. asif@company.com"
              value={customEmail}
              disabled={Boolean(selectedUserId)}
              onChange={(e) => {
                setCustomEmail(e.target.value);
                setFormError(null);
                setFieldErrors((prev) => ({ ...prev, email: "" }));
              }}
              error={fieldErrors.email}
            />

            <Select
              label="Tenant Role"
              required
              value={tenantRole}
              onChange={(e) => {
                setTenantRole(e.target.value);
                setFieldErrors((prev) => ({ ...prev, tenantRole: "" }));
              }}
              options={roleOptions}
              error={fieldErrors.tenantRole}
            />

            {isPlatformOwner ? (
              <span className={styles.warningHint}>
                Platform Owners cannot be assigned the Tenant Admin role.
              </span>
            ) : null}
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={addMember.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-add-member-form"
          variant="primary"
          loading={addMember.isPending}
        >
          Add Member
        </Button>
      </div>
    </>
  );
}

export function ChangeTenantRoleModalContent({
  tenantId,
  userId,
  userName,
  platformRole,
  currentRole,
  onCancel,
}: {
  tenantId: string;
  userId: string;
  userName: string;
  platformRole: string;
  currentRole: string;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const membersQuery = useTenantMembers(tenantId);
  const updateRole = useUpdateTenantMemberRole(tenantId);

  const isPlatformOwner = platformRole === "Platform Owner";
  const assignableRoles = useMemo(
    () => membersQuery.data?.assignableRoles ?? [],
    [membersQuery.data?.assignableRoles]
  );

  const roleOptions = useMemo(() => {
    const hasCurrent = assignableRoles.some((r) => r.name === currentRole);
    const items = buildRoleSelectOptions(assignableRoles, isPlatformOwner);
    if (!hasCurrent && currentRole) {
      items.unshift({ value: currentRole, disabled: false, label: currentRole });
    }
    return items;
  }, [assignableRoles, currentRole, isPlatformOwner]);

  const [newRole, setNewRole] = useState(currentRole);
  const [roleError, setRoleError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState<string | null>(null);

  const handleUpdate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setRoleError(undefined);
    setFormError(null);
    try {
      await updateRole.mutateAsync({ userId, body: { tenantRole: newRole } });
      closeModal();
      showToast(`Tenant role updated to ${newRole}.`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(err, ["tenantRole"], "Failed to update role.");
      setRoleError(mapped.fieldErrors.tenantRole);
      setFormError(mapped.formError);
    }
  };

  if (membersQuery.isLoading) {
    return (
      <div className="modal-body" id="modal-body">
        <Stack direction="vertical" gap="3">
          <Skeleton height="44px" />
          <Skeleton height="44px" />
        </Stack>
      </div>
    );
  }

  if (membersQuery.isError) {
    return (
      <>
        <div className="modal-body" id="modal-body">
          <Alert
            variant="danger"
            title="Unable to load assignable roles"
            description={
              isApiError(membersQuery.error)
                ? membersQuery.error.message
                : "Could not load role options."
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => void membersQuery.refetch()}>
                Retry
              </Button>
            }
          />
        </div>
        <div className="modal-footer">
          <Button variant="secondary" onClick={onCancel}>
            Close
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-change-role-form" onSubmit={(e) => void handleUpdate(e)}>
          <Stack direction="vertical" gap="3">
            {isPlatformOwner ? (
              <Alert
                variant="warning"
                title="Role Restriction"
                description={`"${userName}" is a Platform Owner. A Platform Owner cannot be assigned the Tenant Admin role.`}
              />
            ) : null}

            {formError ? (
              <Alert variant="danger" title="Update failed" description={formError} />
            ) : null}

            <Select
              label="Select New Tenant Role"
              value={newRole}
              onChange={(e) => {
                setNewRole(e.target.value);
                setRoleError(undefined);
              }}
              options={roleOptions}
              hint="Applies scoped access control inside this tenant."
              error={roleError}
            />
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
        >
          Update Role
        </Button>
      </div>
    </>
  );
}
