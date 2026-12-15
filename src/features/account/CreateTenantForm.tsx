"use client";

import React, { useState } from "react";
import { useCreateAccountTenant } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Modal, QrewIcon, Stack } from "@/components/ui";
import { slugify } from "@/lib/slugs";
import { useTerms } from "@/lib/terms";
import { extractAccountApiErrors } from "./account-helpers";
import styles from "./AccountHub.module.css";

const MODAL_CREATE_FORM_ID = "account-hub-modal-create-form";

function useTenantCreateForm(onCreated?: (name: string, slug: string) => void) {
  const { showToast } = useUiFeedback();
  const createMutation = useCreateAccountTenant();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);

  const { fieldErrors, formError } = extractAccountApiErrors(createMutation.error);

  const handleNameChange = (next: string) => {
    setName(next);
    if (!slugTouched) setSlug(slugify(next));
    if (createMutation.error) createMutation.reset();
  };

  const handleSlugChange = (next: string) => {
    setSlugTouched(true);
    setSlug(next);
    if (createMutation.error) createMutation.reset();
  };

  const resetForm = () => {
    setName("");
    setSlug("");
    setSlugTouched(false);
    if (createMutation.error) createMutation.reset();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createMutation.mutateAsync({
        name: name.trim(),
        slug: slug.trim(),
      });
      resetForm();
      showToast(`Created "${created.name}" at /t/${created.slug}.`, "success");
      onCreated?.(created.name, created.slug);
    } catch {
      // Mutation state exposes structured 422/409 errors cleanly.
    }
  };

  return {
    name,
    slug,
    fieldErrors,
    formError,
    isPending: createMutation.isPending,
    handleNameChange,
    handleSlugChange,
    handleSubmit,
  };
}

function TenantCreateFormFields({
  formId,
  showInlineSubmit,
  form,
}: {
  formId: string;
  showInlineSubmit: boolean;
  form: ReturnType<typeof useTenantCreateForm>;
}) {
  const t = useTerms();
  return (
    <form id={formId} onSubmit={form.handleSubmit} noValidate>
      <Stack gap="3">
        <p className={styles.helperCopy}>
          Creating a {t.tenant} sets up an isolated workspace at{" "}
          <code className={styles.inlineCode}>/t/&lt;slug&gt;</code> with you as the
          platform-level Qrew Account holder and automatic first {t.Tenant} Admin.
        </p>

        {form.formError ? (
          <Alert variant="danger" title={`Could not create ${t.tenant}`} description={form.formError} />
        ) : null}

        <Input
          id={`${formId}-name`}
          label={`${t.Tenant} name`}
          placeholder="Northstar Logistics"
          value={form.name}
          error={form.fieldErrors.name}
          disabled={form.isPending}
          onChange={(e) => form.handleNameChange(e.target.value)}
          required
        />

        <Input
          id={`${formId}-slug`}
          label={`${t.Tenant} slug`}
          placeholder="northstar-logistics"
          className={styles.inlineCode}
          value={form.slug}
          error={form.fieldErrors.slug}
          disabled={form.isPending}
          onChange={(e) => form.handleSlugChange(e.target.value)}
          required
        />

        {showInlineSubmit ? (
          <Button
            type="submit"
            variant="primary"
            className={styles.fullWidthButton}
            loading={form.isPending}
            leftIcon={<QrewIcon name="plus" size={15} />}
          >
            Create {t.tenant}
          </Button>
        ) : null}
      </Stack>
    </form>
  );
}

export function CreateTenantForm({ formId }: { formId: string }) {
  const form = useTenantCreateForm();
  return <TenantCreateFormFields formId={formId} showInlineSubmit form={form} />;
}

export function CreateTenantModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const terms = useTerms();
  const t = useTerms();
  const form = useTenantCreateForm(() => onClose());

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeDisabled={form.isPending}
      title={`Create ${t.tenant}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" size="sm" disabled={form.isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={MODAL_CREATE_FORM_ID}
            variant="primary"
            size="sm"
            loading={form.isPending}
            leftIcon={<QrewIcon name="plus" size={14} />}
          >
            Create {terms.tenant}
          </Button>
        </>
      }
    >
      <TenantCreateFormFields formId={MODAL_CREATE_FORM_ID} showInlineSubmit={false} form={form} />
    </Modal>
  );
}
