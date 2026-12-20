"use client";

import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { officeKeys, useCreateOfficeRole, useUpdateOfficeRole } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Select, Stack } from "@/components/ui";
import type { RoleDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { mapOfficeAdminRoleError, slugifyAdminRoleKey } from "./office-admin-roles-helpers";
import styles from "./OfficeAdminRolesView.module.css";

interface CreateRoleProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly roles: readonly RoleDto[];
  readonly onCreated: (roleId: string) => void;
  readonly onCancel: () => void;
}

export function CreateAdminOfficeRoleModalContent({
  tenantId,
  officeId,
  roles,
  onCreated,
  onCancel,
}: CreateRoleProps) {
  const terms = useTerms();
  const queryClient = useQueryClient();
  const { showToast, closeModal } = useUiFeedback();
  const createRole = useCreateOfficeRole(tenantId, officeId);

  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [keyTouched, setKeyTouched] = useState(false);
  const [templateRoleId, setTemplateRoleId] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; key?: string }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const tpl = templateRoleId ? roles.find((r) => r.id === templateRoleId) : null;
    try {
      const created = await createRole.mutateAsync({
        key: key.trim() || slugifyAdminRoleKey(name),
        name: name.trim(),
        permissions: tpl ? [...tpl.permissions] : [],
      });
      showToast(`Created role "${created.name}"`, "success");
      closeModal();
      onCreated(created.id);
    } catch (error) {
      const mapped = mapOfficeAdminRoleError(error, `Unable to create ${terms.office} role.`);
      setFormError(mapped.formError ?? mapped.fieldErrors.permissions ?? null);
      setFieldErrors({ name: mapped.fieldErrors.name, key: mapped.fieldErrors.key });
      if (mapped.isDisabledError) {
        void queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) });
      }
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Stack direction="vertical" gap="4">
        {formError ? (
          <Alert variant="danger" title="Could not create role" description={formError} />
        ) : null}

        <Input
          label="Role Name"
          type="text"
          required
          minLength={2}
          maxLength={100}
          value={name}
          error={fieldErrors.name}
          onChange={(e) => {
            const nextName = e.target.value;
            setName(nextName);
            if (!keyTouched) setKey(slugifyAdminRoleKey(nextName));
          }}
          placeholder="e.g. Packer"
        />

        <Input
          label="Role Key"
          type="text"
          required
          minLength={2}
          maxLength={63}
          value={key}
          error={fieldErrors.key}
          hint="Lowercase letters, numbers, hyphens, or underscores. Cannot be changed later."
          onChange={(e) => {
            setKeyTouched(true);
            setKey(e.target.value);
          }}
          placeholder="e.g. packer"
        />

        <Select
          label="Start from Permissions"
          value={templateRoleId}
          options={[
            { value: "", label: "Start blank (0 permissions)" },
            ...roles.map((r) => ({
              value: r.id,
              label: `${r.name} (${r.permissions.length} permissions)`,
            })),
          ]}
          onChange={(e) => setTemplateRoleId(e.target.value)}
        />

        <div className={styles.modalActions}>
          <Button
            type="button"
            variant="secondary"
            disabled={createRole.isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={createRole.isPending}>
            Create Role
          </Button>
        </div>
      </Stack>
    </form>
  );
}

interface EditRoleProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly role: RoleDto;
  readonly onCancel: () => void;
}

export function EditAdminOfficeRoleModalContent({
  tenantId,
  officeId,
  role,
  onCancel,
}: EditRoleProps) {
  const queryClient = useQueryClient();
  const { showToast, closeModal } = useUiFeedback();
  const updateRole = useUpdateOfficeRole(tenantId, officeId);

  const [name, setName] = useState(role.name);
  const [formError, setFormError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>(undefined);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setNameError(undefined);
    try {
      await updateRole.mutateAsync({
        roleId: role.id,
        body: { name: name.trim() },
      });
      showToast(`Updated "${name.trim()}"`, "success");
      closeModal();
    } catch (error) {
      const mapped = mapOfficeAdminRoleError(error, "Unable to update role.");
      setFormError(mapped.formError);
      setNameError(mapped.fieldErrors.name);
      if (mapped.isDisabledError) {
        void queryClient.invalidateQueries({ queryKey: officeKeys.modules.all(tenantId, officeId) });
      }
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Stack direction="vertical" gap="4">
        {formError ? (
          <Alert variant="danger" title="Could not update role" description={formError} />
        ) : null}

        <Input
          label="Role Name"
          type="text"
          required
          minLength={2}
          maxLength={100}
          disabled={role.isSystem}
          value={name}
          error={nameError}
          onChange={(e) => setName(e.target.value)}
        />

        <div className={styles.modalActions}>
          <Button
            type="button"
            variant="secondary"
            disabled={updateRole.isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={role.isSystem}
            loading={updateRole.isPending}
          >
            Save Changes
          </Button>
        </div>
      </Stack>
    </form>
  );
}
