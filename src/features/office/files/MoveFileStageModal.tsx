"use client";

import React, { useMemo, useState } from "react";
import { useCommerceFieldDefinitions, useMoveOpsFileStage } from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Modal, Select, Stack, Textarea } from "@/components/ui";
import type { FileDto, FileWorkflowDto } from "@/contracts";
import { CustomFieldsForm } from "../ecommerce/CustomFieldsForm";
import {
  getAllowedTargetStages,
  getRequiredFieldDefinitionsForStage,
  mapOpsFileApiError,
  pickAllowedFieldValues,
} from "./ops-files-helpers";

interface MoveFileStageModalProps {
  readonly open: boolean;
  readonly tenantId: string;
  readonly officeId: string;
  readonly file: FileDto;
  readonly workflow: FileWorkflowDto;
  readonly onClose: () => void;
  readonly onMoved?: (updated: FileDto) => void;
}

export function MoveFileStageModal({
  open,
  tenantId,
  officeId,
  file,
  workflow,
  onClose,
  onMoved,
}: MoveFileStageModalProps) {
  const { showToast } = useUiFeedback();
  const moveMutation = useMoveOpsFileStage(tenantId, officeId);
  const fieldsQuery = useCommerceFieldDefinitions(tenantId, officeId, "file");

  const allowedTargets = useMemo(
    () => getAllowedTargetStages(file.stageId, workflow),
    [file.stageId, workflow]
  );

  const [toStageId, setToStageId] = useState<string>(allowedTargets[0]?.id ?? "");
  const [note, setNote] = useState("");
  const [fields, setFields] = useState<Record<string, unknown>>(() => ({ ...file.fields }));
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const requiredDefs = useMemo(
    () => getRequiredFieldDefinitionsForStage(toStageId, workflow, fieldsQuery.data ?? []),
    [toStageId, workflow, fieldsQuery.data]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!toStageId || moveMutation.isPending) return;
    setFormError(null);
    setFieldErrors({});

    const requiredKeys = requiredDefs.map((d) => d.key);
    const requiredFieldsPayload = pickAllowedFieldValues(fields, requiredKeys);

    try {
      const updated = await moveMutation.mutateAsync({
        fileId: file.id,
        body: {
          toStageId,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(requiredKeys.length > 0 ? { fields: requiredFieldsPayload } : {}),
        },
      });
      showToast(`Moved to ${updated.stageName}`, "success");
      onMoved?.(updated);
      onClose();
    } catch (err) {
      const mapped = mapOpsFileApiError(err, "Unable to move file stage.");
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={`Move Stage · ${file.displayNumber}`} size="md">
      {allowedTargets.length === 0 ? (
        <Stack direction="vertical" gap="4">
          <Alert
            variant="info"
            title="No allowed transitions"
            description={`There are no configured transitions out of "${file.stageName}".`}
          />
          <Stack direction="horizontal" justify="end">
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </Stack>
        </Stack>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)}>
          <Stack direction="vertical" gap="4">
            {formError ? <Alert variant="danger" title={formError} /> : null}

            <Select
              label="Target Stage"
              required
              value={toStageId}
              onChange={(e) => {
                setToStageId(e.target.value);
                setFormError(null);
                setFieldErrors({});
              }}
              error={fieldErrors.toStageId}
              disabled={moveMutation.isPending}
              options={allowedTargets.map((s) => ({
                value: s.id,
                label: s.name,
              }))}
            />

            {requiredDefs.length > 0 ? (
              <CustomFieldsForm
                title="Required for Target Stage"
                definitions={requiredDefs}
                values={fields}
                onChange={setFields}
                errors={fieldErrors}
                disabled={moveMutation.isPending}
              />
            ) : null}

            <Textarea
              label="Move Note (optional)"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={fieldErrors.note}
              disabled={moveMutation.isPending}
              placeholder="Add context for this stage change"
            />

            <Stack direction="horizontal" gap="2" justify="end">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                disabled={moveMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={moveMutation.isPending}>
                Move Stage
              </Button>
            </Stack>
          </Stack>
        </form>
      )}
    </Modal>
  );
}
