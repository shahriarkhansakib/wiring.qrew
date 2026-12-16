"use client";

import React, { useMemo, useState } from "react";
import {
  isApiError,
  useCreatePlatformUser,
  useUpdatePlatformUser,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Avatar, Button, Input, Modal, Select, Stack } from "@/components/ui";
import {
  PLATFORM_ROLE_NAMES,
  type PlatformRoleSummaryDto,
  type PlatformUserDto,
} from "@/contracts";
import { parseApiFormErrors } from "./platform-access-helpers";
import styles from "./SuperAdminPlatformAccessView.module.css";
import { useTerms } from "@/lib/terms";

function buildRoleOptions(roles: readonly PlatformRoleSummaryDto[]) {
  if (roles.length > 0) {
    return roles.map((role) => ({ value: role.name, label: role.name }));
  }
  return PLATFORM_ROLE_NAMES.map((name) => ({ value: name, label: name }));
}

export function CreatePlatformUserModal({
  open,
  roles,
  onClose,
}: {
  open: boolean;
  roles: readonly PlatformRoleSummaryDto[];
  onClose: () => void;
}) {
  const terms = useTerms();
  const { showToast } = useUiFeedback();
  const createMutation = useCreatePlatformUser();
  const roleOptions = useMemo(() => buildRoleOptions(roles), [roles]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [platformRole, setPlatformRole] = useState<string>("Platform Admin");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const nextFieldErrors: Record<string, string> = {};
    if (cleanName.length < 2) {
      nextFieldErrors.name = "Name must be at least 2 characters.";
    }
    if (!cleanEmail) {
      nextFieldErrors.email = "Email address is required.";
    }
    if (!platformRole) {
      nextFieldErrors.platformRole = "Select a platform role.";
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError(null);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      const created = await createMutation.mutateAsync({
        name: cleanName,
        email: cleanEmail,
        platformRole,
      });
      showToast(`Administrator "${created.name}" created.`, "success");
      onClose();
    } catch (err) {
      const parsed = parseApiFormErrors(err, "Failed to create administrator.");
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create Platform Administrator"
      description="Direct account provisioning — MFA is mandatory on first sign-in."
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="sa-create-admin-form"
            variant="primary"
            loading={createMutation.isPending}
          >
            Create Administrator
          </Button>
        </div>
      }
    >
      <form id="sa-create-admin-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          {formError ? (
            <Alert variant="danger" title="Could not create account" description={formError} />
          ) : null}

          <Input
            label="Full Name"
            required
            placeholder="e.g. Nadia Rahman"
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setName(e.target.value);
              setFieldErrors((prev) => ({ ...prev, name: "" }));
              setFormError(null);
            }}
          />

          <Input
            label="Email Address"
            type="email"
            required
            placeholder="e.g. nadia@qrew.io"
            value={email}
            error={fieldErrors.email}
            onChange={(e) => {
              setEmail(e.target.value);
              setFieldErrors((prev) => ({ ...prev, email: "" }));
              setFormError(null);
            }}
          />

          <Select
            label="Platform Role"
            required
            options={roleOptions}
            value={platformRole}
            error={fieldErrors.platformRole}
            onChange={(e) => {
              setPlatformRole(e.target.value);
              setFieldErrors((prev) => ({ ...prev, platformRole: "" }));
              setFormError(null);
            }}
            hint={`Platform Owner holds root authority and cannot hold ${terms.Tenant} Admin membership.`}
          />
        </Stack>
      </form>
    </Modal>
  );
}

export function EditPlatformUserModal({
  user,
  roles,
  onClose,
}: {
  user: PlatformUserDto;
  roles: readonly PlatformRoleSummaryDto[];
  onClose: () => void;
}) {
  const { showToast } = useUiFeedback();
  const updateMutation = useUpdatePlatformUser();
  const roleOptions = useMemo(() => buildRoleOptions(roles), [roles]);

  const [name, setName] = useState(user.name);
  const [platformRole, setPlatformRole] = useState(user.platformRole);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setFieldErrors({ name: "Name must be at least 2 characters." });
      setFormError(null);
      return;
    }

    if (cleanName === user.name && platformRole === user.platformRole) {
      onClose();
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      const updated = await updateMutation.mutateAsync({
        userId: user.id,
        body: {
          ...(cleanName !== user.name ? { name: cleanName } : {}),
          ...(platformRole !== user.platformRole ? { platformRole } : {}),
        },
      });
      showToast(`Updated "${updated.name}" (${updated.platformRole}).`, "success");
      onClose();
    } catch (err) {
      if (isApiError(err) && err.isNotFound) {
        showToast("That administrator account no longer exists.", "info");
        onClose();
        return;
      }
      const parsed = parseApiFormErrors(err, "Failed to update administrator.");
      setFieldErrors(parsed.fieldErrors);
      setFormError(parsed.formError);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit Administrator Role"
      description="Change assigned platform authority or display name."
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="sa-edit-admin-form"
            variant="primary"
            loading={updateMutation.isPending}
          >
            Save Changes
          </Button>
        </div>
      }
    >
      <form id="sa-edit-admin-form" onSubmit={handleSubmit}>
        <Stack gap="4">
          <div className={styles.modalIdentity}>
            <Avatar name={user.name} size="sm" />
            <div className={styles.modalIdentityMeta}>
              <div className={styles.modalIdentityName}>{user.name}</div>
              <div className={styles.modalIdentityEmail}>{user.email}</div>
            </div>
          </div>

          {formError ? (
            <Alert variant="danger" title="Could not update administrator" description={formError} />
          ) : null}

          <Input
            label="Full Name"
            required
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setName(e.target.value);
              setFieldErrors((prev) => ({ ...prev, name: "" }));
              setFormError(null);
            }}
          />

          <Select
            label="Assigned Platform Role"
            required
            options={roleOptions}
            value={platformRole}
            error={fieldErrors.platformRole}
            onChange={(e) => {
              setPlatformRole(e.target.value);
              setFieldErrors((prev) => ({ ...prev, platformRole: "" }));
              setFormError(null);
            }}
            hint="Last active Platform Owner and combined admin pool are protected."
          />
        </Stack>
      </form>
    </Modal>
  );
}
