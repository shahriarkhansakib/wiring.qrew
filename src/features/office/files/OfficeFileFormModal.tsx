"use client";

import React, { useState } from "react";
import {
  useCommerceCustomers,
  useCommerceFieldDefinitions,
  useCreateOpsFile,
  useUpdateOpsFile,
} from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Input, Modal, Select, Stack } from "@/components/ui";
import type { FileDto, FileStageDto } from "@/contracts";
import { useEffectiveLabels } from "@/lib/terms";
import { CustomFieldsForm } from "../ecommerce/CustomFieldsForm";
import { CustomFieldsUnavailable } from "../ecommerce/CustomFieldsUnavailable";
import { mapOpsFileApiError, pickAllowedFieldValues } from "./ops-files-helpers";

interface OfficeFileFormModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly file: FileDto | null;
  readonly stages: readonly FileStageDto[];
  readonly onClose: () => void;
  readonly onSaved?: (saved: FileDto) => void;
}

export function OfficeFileFormModal({
  open,
  tenantId,
  officeId,
  file,
  stages,
  onClose,
  onSaved,
}: OfficeFileFormModalProps) {
  const { showToast } = useUiFeedback();
  const { moduleLabels } = useEffectiveLabels();
  const fileSingular = moduleLabels?.ops_files?.singular ?? "File";
  const clientSingular = moduleLabels?.clients?.singular ?? "Client";

  const scope = { type: "office" as const, tenantId, officeId };
  const canReadClients = useCan("office.client.read", scope).allowed;

  const customersQuery = useCommerceCustomers(
    canReadClients ? tenantId : "",
    canReadClients ? officeId : "",
    { status: "active", pageSize: 100 }
  );
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "file");
  const createMutation = useCreateOpsFile(tenantId, officeId);
  const updateMutation = useUpdateOpsFile(tenantId, officeId);

  const [title, setTitle] = useState(file?.title ?? "");
  const [clientId, setClientId] = useState<string>(file?.clientId ?? "");
  const [stageId, setStageId] = useState<string>(file?.stageId ?? stages[0]?.id ?? "");
  const [fields, setFields] = useState<Record<string, unknown>>(() => ({
    ...(file?.fields ?? {}),
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isEditing = Boolean(file);
  const isArchived = file?.archivedAt !== null && file !== null;
  const isPending = createMutation.isPending || updateMutation.isPending;
  const fieldsUnavailable = fieldsQuery.isError;
  const activeStages = stages.filter((s) => s.retiredAt === null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isArchived || isPending) return;
    setFormError(null);
    setFieldErrors({});

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFieldErrors({ title: `${fileSingular} title is required` });
      return;
    }

    const activeFieldKeys = (fieldsQuery.data ?? [])
      .filter((d) => d.retiredAt === null)
      .map((d) => d.key);
    const activeFieldsPayload = pickAllowedFieldValues(fields, activeFieldKeys);

    try {
      let saved: FileDto;
      if (file) {
        saved = await updateMutation.mutateAsync({
          fileId: file.id,
          body: {
            title: trimmedTitle,
            clientId: clientId || null,
            ...(fieldsUnavailable ? {} : { fields: activeFieldsPayload }),
          },
        });
        showToast(`${fileSingular} updated`, "success");
      } else {
        saved = await createMutation.mutateAsync({
          title: trimmedTitle,
          clientId: clientId || null,
          ...(stageId ? { stageId } : {}),
          fields: fieldsUnavailable ? {} : activeFieldsPayload,
        });
        showToast(`${fileSingular} created`, "success");
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const mapped = mapOpsFileApiError(err, `Failed to save ${fileSingular.toLowerCase()}.`);
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? `Edit ${fileSingular}` : `New ${fileSingular}`}
      size="lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)}>
        <Stack direction="vertical" gap="4">
          {formError ? <Alert variant="danger" title={formError} /> : null}

          <Input
            label={`${fileSingular} Title`}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            error={fieldErrors.title}
            disabled={isPending || isArchived}
            placeholder={`Enter ${fileSingular.toLowerCase()} title`}
          />

          {canReadClients ? (
            <Select
              label={clientSingular}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              error={fieldErrors.clientId}
              disabled={isPending || isArchived}
              options={[
                { value: "", label: `No ${clientSingular.toLowerCase()} linked` },
                ...(customersQuery.data?.items ?? []).map((c) => ({
                  value: c.id,
                  label: c.name,
                })),
              ]}
            />
          ) : null}

          {!isEditing && activeStages.length > 0 ? (
            <Select
              label="Initial Stage"
              value={stageId}
              onChange={(e) => setStageId(e.target.value)}
              error={fieldErrors.stageId}
              disabled={isPending}
              options={activeStages.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
            />
          ) : null}

          {fieldsUnavailable ? (
            <CustomFieldsUnavailable onRetry={() => void fieldsQuery.refetch()} />
          ) : (
            <CustomFieldsForm
              title="Custom Fields"
              definitions={fieldsQuery.data ?? []}
              values={fields}
              onChange={setFields}
              errors={fieldErrors}
              disabled={isPending || isArchived}
            />
          )}

          <Stack direction="horizontal" gap="2" justify="end">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isPending} disabled={isArchived}>
              {isEditing ? "Save Changes" : `Create ${fileSingular}`}
            </Button>
          </Stack>
        </Stack>
      </form>
    </Modal>
  );
}
