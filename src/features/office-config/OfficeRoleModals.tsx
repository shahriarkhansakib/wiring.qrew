"use client";

import React, { useState } from "react";
import { useCreateOfficeRole, useUpdateOfficeRole } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, QrewIcon, Select, Stack, Textarea } from "@/components/ui";
import type { OfficeRoleDto } from "@/contracts";
import { mapOfficeRoleApiError, OFFICE_ROLE_COLORS } from "./office-roles-helpers";
import styles from "./OfficeRolesPermissionsView.module.css";

interface CreateOfficeRoleModalContentProps {
  readonly officeId: string;
  readonly roles: readonly OfficeRoleDto[];
  readonly onCreated: (roleId: string) => void;
  readonly onCancel: () => void;
}

export function CreateOfficeRoleModalContent({
  officeId,
  roles,
  onCreated,
  onCancel,
}: CreateOfficeRoleModalContentProps) {
  const { showToast, closeModal } = useUiFeedback();
  const createRole = useCreateOfficeRole(officeId);
  const baseline = roles.find((r) => r.key === "office_member") ?? roles[0];

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [templateRoleId, setTemplateRoleId] = useState(baseline?.id ?? "");
  const [color, setColor] = useState<string>(OFFICE_ROLE_COLORS[0].hex);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    description?: string;
    color?: string;
  }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    const tpl = templateRoleId ? roles.find((r) => r.id === templateRoleId) : null;
    try {
      const created = await createRole.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        color,
        permissions: tpl ? [...tpl.permissions] : [],
      });
      showToast(`Created role "${created.name}"`, "success");
      closeModal();
      onCreated(created.id);
    } catch (error) {
      const mapped = mapOfficeRoleApiError(error, "Unable to create office role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Stack direction="vertical" gap="4">
        {formError ? <Alert variant="danger" title="Could not create role" description={formError} /> : null}

        <Input
          label="Role Name"
          type="text"
          required
          minLength={2}
          maxLength={80}
          value={name}
          error={fieldErrors.name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Customs Auditor"
        />

        <Textarea
          label="Description"
          rows={2}
          maxLength={300}
          value={description}
          error={fieldErrors.description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Short summary of what this role manages in the office."
        />

        <Select
          label="Start from Permissions Template"
          value={templateRoleId}
          options={[
            { value: "", label: "Start blank (no permissions)" },
            ...roles.map((r) => ({
              value: r.id,
              label: `${r.name} (${r.permissions.length} permissions)`,
            })),
          ]}
          onChange={(e) => setTemplateRoleId(e.target.value)}
        />

        <div>
          <span className={styles.fieldLabel}>Role Color</span>
          <div className={styles.swatches}>
            {OFFICE_ROLE_COLORS.map((c) => {
              const selected = color.toLowerCase() === c.hex.toLowerCase();
              return (
                <Button
                  key={c.hex}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Select color ${c.label}`}
                  aria-pressed={selected}
                  onClick={() => setColor(c.hex)}
                  style={{ "--local-swatch-color": c.hex }}
                  className={`${styles.swatch}${selected ? ` ${styles.swatchSelected}` : ""}`}
                >
                  {selected ? <QrewIcon name="check" size={14} /> : null}
                </Button>
              );
            })}
          </div>
        </div>

        <div className={styles.modalActions}>
          <Button type="button" variant="secondary" disabled={createRole.isPending} onClick={onCancel}>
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

interface EditOfficeRoleModalContentProps {
  readonly officeId: string;
  readonly role: OfficeRoleDto;
  readonly onCancel: () => void;
}

export function EditOfficeRoleModalContent({
  officeId,
  role,
  onCancel,
}: EditOfficeRoleModalContentProps) {
  const { showToast, closeModal } = useUiFeedback();
  const updateRole = useUpdateOfficeRole(officeId);

  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description);
  const [color, setColor] = useState(role.color);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    description?: string;
    color?: string;
  }>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    try {
      await updateRole.mutateAsync({
        roleId: role.id,
        body: {
          ...(role.isSystem ? {} : { name: name.trim() }),
          description: description.trim(),
          color,
        },
      });
      showToast(`Updated "${role.isSystem ? role.name : name.trim()}"`, "success");
      closeModal();
    } catch (error) {
      const mapped = mapOfficeRoleApiError(error, "Unable to update role.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Stack direction="vertical" gap="4">
        {formError ? <Alert variant="danger" title="Could not update role" description={formError} /> : null}

        <Input
          label="Role Name"
          type="text"
          required
          minLength={2}
          maxLength={80}
          disabled={role.isSystem}
          value={name}
          error={fieldErrors.name}
          hint={role.isSystem ? "System role names cannot be changed." : undefined}
          onChange={(e) => setName(e.target.value)}
        />

        <Textarea
          label="Description"
          rows={2}
          maxLength={300}
          value={description}
          error={fieldErrors.description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div>
          <span className={styles.fieldLabel}>Role Color</span>
          <div className={styles.swatches}>
            {OFFICE_ROLE_COLORS.map((c) => {
              const selected = color.toLowerCase() === c.hex.toLowerCase();
              return (
                <Button
                  key={c.hex}
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Select color ${c.label}`}
                  aria-pressed={selected}
                  onClick={() => setColor(c.hex)}
                  style={{ "--local-swatch-color": c.hex }}
                  className={`${styles.swatch}${selected ? ` ${styles.swatchSelected}` : ""}`}
                >
                  {selected ? <QrewIcon name="check" size={14} /> : null}
                </Button>
              );
            })}
          </div>
        </div>

        <div className={styles.modalActions}>
          <Button type="button" variant="secondary" disabled={updateRole.isPending} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={updateRole.isPending}>
            Save Changes
          </Button>
        </div>
      </Stack>
    </form>
  );
}
