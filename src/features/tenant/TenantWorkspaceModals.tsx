"use client";

import React, { useState } from "react";
import {
  isApiError,
  useCreateTenantWorkspaceOffice,
  useUpdateTenantWorkspaceOffice,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Stack } from "@/components/ui";
import type { OfficeDto } from "@/contracts";
import { useTerms } from "@/lib/terms";
import { extractFieldErrors } from "./tenant-workspace-utils";

function slugifyOfficeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

export function CreateOfficeModalContent({
  tenantId,
  onCancel,
}: {
  tenantId: string;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const t = useTerms();
  const createOfficeMutation = useCreateTenantWorkspaceOffice(tenantId);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [currency, setCurrency] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = slug.trim();
    const nextErrors: Record<string, string> = {};
    if (cleanName.length < 2) {
      nextErrors.name = `${t.Office} name must be at least 2 characters.`;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length < 2) {
      nextErrors.slug = "Slug must be lowercase letters, numbers, and single hyphens (min 2 chars).";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      const created = await createOfficeMutation.mutateAsync({
        name: cleanName,
        slug: cleanSlug,
        ...(currency.trim() ? { currency: currency.trim().toUpperCase() } : {}),
      });
      closeModal();
      showToast(`${t.Office} "${created.name}" created.`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(
        err,
        ["name", "slug", "currency"],
        `Failed to create ${t.office}.`
      );
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-create-office-form" onSubmit={(e) => void handleCreate(e)}>
          <Stack gap="4">
            {formError ? (
              <Alert variant="danger" title={`Could not create ${t.office}`} description={formError} />
            ) : null}
            <Input
              label={`${t.Office} Name`}
              required
              placeholder={`e.g. Downtown Regional ${t.Office}`}
              value={name}
              onChange={(e) => {
                const nextName = e.target.value;
                setName(nextName);
                if (!slugTouched) {
                  setSlug(slugifyOfficeName(nextName));
                }
                setFieldErrors((prev) => ({ ...prev, name: "" }));
                setFormError(null);
              }}
              error={fieldErrors.name}
            />
            <Input
              label={`${t.Office} Slug`}
              required
              placeholder="e.g. downtown-regional"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
                setFieldErrors((prev) => ({ ...prev, slug: "" }));
                setFormError(null);
              }}
              error={fieldErrors.slug}
            />
            <Input
              label="Currency (optional ISO 4217)"
              placeholder="e.g. BDT or USD"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                setFieldErrors((prev) => ({ ...prev, currency: "" }));
              }}
              error={fieldErrors.currency}
            />
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={createOfficeMutation.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-create-office-form"
          variant="primary"
          loading={createOfficeMutation.isPending}
        >
          Create {t.Office}
        </Button>
      </div>
    </>
  );
}

export function EditOfficeModalContent({
  tenantId,
  office,
  onCancel,
}: {
  tenantId: string;
  office: OfficeDto;
  onCancel: () => void;
}) {
  const { showToast, closeModal } = useUiFeedback();
  const t = useTerms();
  const updateOffice = useUpdateTenantWorkspaceOffice(tenantId);

  const [name, setName] = useState(office.name);
  const [slug, setSlug] = useState(office.slug);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = slug.trim();
    const nextErrors: Record<string, string> = {};
    if (cleanName.length < 2) {
      nextErrors.name = `${t.Office} name must be at least 2 characters.`;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(cleanSlug) || cleanSlug.length < 2) {
      nextErrors.slug = "Slug must be lowercase letters, numbers, and single hyphens (min 2 chars).";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setFormError(null);
    try {
      await updateOffice.mutateAsync({
        officeId: office.id,
        body: {
          name: cleanName,
          slug: cleanSlug,
        },
      });
      closeModal();
      showToast(`${t.Office} "${cleanName}" updated.`, "success");
    } catch (err) {
      if (isApiError(err) && err.status === 404) {
        closeModal();
        showToast(err.message, "danger");
        return;
      }
      const mapped = extractFieldErrors(err, ["name", "slug"], `Failed to update ${t.office}.`);
      setFieldErrors(mapped.fieldErrors);
      setFormError(mapped.formError);
    }
  };

  return (
    <>
      <div className="modal-body" id="modal-body">
        <form id="tenant-edit-office-form" onSubmit={(e) => void handleSave(e)}>
          <Stack direction="vertical" gap="4">
            {formError ? (
              <Alert variant="danger" title="Update failed" description={formError} />
            ) : null}
            <Input
              label={`${t.Office} Name`}
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: "" }));
              }}
              error={fieldErrors.name}
            />
            <Input
              label={`${t.Office} Slug`}
              required
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                setFieldErrors((prev) => ({ ...prev, slug: "" }));
              }}
              error={fieldErrors.slug}
            />
          </Stack>
        </form>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onCancel} disabled={updateOffice.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="tenant-edit-office-form"
          variant="primary"
          loading={updateOffice.isPending}
        >
          Save Changes
        </Button>
      </div>
    </>
  );
}
