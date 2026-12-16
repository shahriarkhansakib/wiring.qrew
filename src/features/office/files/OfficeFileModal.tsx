"use client";

import React, { useState } from "react";
import { useAdvanceOfficeFileStage, useCreateOfficeFile, useUpdateOfficeFile } from "@/api";
import { Alert, Badge, Button, Input, Modal, Select } from "@/components/ui";
import type {
  OfficeClientDto,
  OfficeConfiguredFields,
  OfficeConfiguredFieldValue,
  OfficeFileDto,
  OfficePageFieldConfigDto,
} from "@/contracts";
import { ConfiguredFieldsInputs, extractApiErrors } from "../office-ui-helpers";
import styles from "../office-views.module.css";
import { useTerms } from "@/lib/terms";

interface OfficeFileModalProps {
  open: boolean;
  officeId: string;
  file: OfficeFileDto | null;
  clients: readonly OfficeClientDto[];
  fieldConfigs: readonly OfficePageFieldConfigDto[];
  onClose: () => void;
}

export function OfficeFileModal({
  open,
  officeId,
  file,
  clients,
  fieldConfigs,
  onClose,
}: OfficeFileModalProps) {
  const terms = useTerms();
  const isEdit = Boolean(file);
  const isArchived = file?.lifecycleStatus === "archived";

  const [fileCode, setFileCode] = useState(file?.fileCode ?? "");
  const [title, setTitle] = useState(file?.title ?? "");
  const [clientId, setClientId] = useState(file?.clientId ?? "");
  const [fields, setFields] = useState<OfficeConfiguredFields>(file?.fields ?? {});
  const [targetStageKey, setTargetStageKey] = useState(
    file?.stageKey === "created" ? "completed" : "created"
  );
  const [stageError, setStageError] = useState<string | null>(null);

  const createMutation = useCreateOfficeFile(officeId);
  const updateMutation = useUpdateOfficeFile(officeId);
  const advanceStageMutation = useAdvanceOfficeFileStage(officeId);

  const activeMutation = isEdit ? updateMutation : createMutation;
  const { fieldErrors, formError } = extractApiErrors(activeMutation.error);
  const dynamicFieldConfigs = fieldConfigs.filter((f) => !f.isSystem);

  const handleFieldChange = (key: string, value: OfficeConfiguredFieldValue) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (isEdit && file) {
        await updateMutation.mutateAsync({
          fileId: file.id,
          body: {
            title: title.trim(),
            clientId: clientId || null,
            ...(Object.keys(fields).length > 0 ? { fields } : {}),
          },
        });
      } else {
        await createMutation.mutateAsync({
          fileCode: fileCode.trim(),
          title: title.trim(),
          clientId: clientId || null,
          fields,
        });
      }
      onClose();
    } catch {
      // surfaced via activeMutation.error
    }
  };

  const handleAdvanceStage = async () => {
    if (!file) return;
    setStageError(null);
    try {
      await advanceStageMutation.mutateAsync({
        fileId: file.id,
        body: { targetStageKey: targetStageKey.trim() },
      });
      onClose();
    } catch (err) {
      const { formError: nextErr } = extractApiErrors(err);
      setStageError(nextErr ?? "Unable to transition workflow stage.");
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit File ${file?.fileCode ?? ""}` : `Create ${terms.Office} File`}
      footer={
        <div className={styles.modalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!isArchived ? (
            <Button
              type="submit"
              form="office-file-form"
              variant="primary"
              loading={isSaving}
            >
              {isEdit ? "Save Changes" : "Create File"}
            </Button>
          ) : null}
        </div>
      }
    >
      <form id="office-file-form" className={styles.formGrid} onSubmit={handleSubmit}>
        {formError ? <Alert variant="danger" title="Save failed" description={formError} /> : null}
        {!isEdit ? (
          <Input
            label="File Code"
            required
            value={fileCode}
            error={fieldErrors.fileCode}
            onChange={(e) => setFileCode(e.target.value)}
            placeholder="FILE-2026-001"
          />
        ) : null}
        <Input
          label="Title"
          required
          disabled={isArchived}
          value={title}
          error={fieldErrors.title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Shipment or engagement title"
        />
        <Select
          label="Client"
          disabled={isArchived}
          value={clientId}
          error={fieldErrors.clientId}
          options={[
            { value: "", label: "Unassigned" },
            ...clients.map((c) => ({ value: c.id, label: c.name })),
          ]}
          onChange={(e) => setClientId(e.target.value)}
        />
        <ConfiguredFieldsInputs
          fieldConfigs={dynamicFieldConfigs}
          values={fields}
          onChange={handleFieldChange}
          fieldErrors={fieldErrors}
          disabled={isArchived}
        />

        {isEdit && file && !isArchived ? (
          <div className={styles.stageBox}>
            <div className={styles.actionsRow}>
              <span className={styles.muted}>Current Stage:</span>
              <Badge variant={file.isTerminalStage ? "success" : "info"}>{file.stageLabel}</Badge>
            </div>
            {stageError ? (
              <Alert variant="danger" title="Stage transition blocked" description={stageError} />
            ) : null}
            <div className={styles.stageControls}>
              <Input
                label="Target Stage Key"
                value={targetStageKey}
                onChange={(e) => setTargetStageKey(e.target.value)}
                placeholder="completed"
              />
              <Button
                type="button"
                variant="secondary"
                loading={advanceStageMutation.isPending}
                onClick={handleAdvanceStage}
              >
                Advance Stage
              </Button>
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}
