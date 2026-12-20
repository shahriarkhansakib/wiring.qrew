"use client";

import React, { useState } from "react";
import {
  useCreateFieldDefinition,
  useCreatePlatformFieldDefinition,
  useUpdateFieldDefinition,
  useUpdatePlatformFieldDefinition,
  type ModuleConfigContextMode,
} from "@/api";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Alert, Button, Checkbox, Grid, Input, QrewIcon, Select, Stack } from "@/components/ui";
import {
  CustomFieldKeySchema,
  type CustomFieldEntity,
  type CustomFieldType,
  type FieldDefinitionDto,
} from "@/contracts";
import {
  CUSTOM_FIELD_TYPE_OPTIONS,
  isSelectCustomFieldType,
  mapCustomFieldApiError,
  slugifyCustomFieldKey,
} from "./office-custom-fields-helpers";
import styles from "./OfficeCustomFieldsView.module.css";

interface OfficeCustomFieldModalProps {
  readonly tenantId: string;
  readonly officeId: string;
  readonly entity: CustomFieldEntity;
  readonly existingField?: FieldDefinitionDto;
  readonly nextSortOrder: number;
  readonly context?: ModuleConfigContextMode;
  readonly onClose: () => void;
}

export function OfficeCustomFieldModal({
  tenantId,
  officeId,
  entity,
  existingField,
  nextSortOrder,
  context = "office",
  onClose,
}: OfficeCustomFieldModalProps) {
  const isEdit = Boolean(existingField);
  const { showToast } = useUiFeedback();
  const officeCreateMutation = useCreateFieldDefinition(tenantId, officeId);
  const officeUpdateMutation = useUpdateFieldDefinition(tenantId, officeId);
  const platformCreateMutation = useCreatePlatformFieldDefinition(tenantId, officeId);
  const platformUpdateMutation = useUpdatePlatformFieldDefinition(tenantId, officeId);
  const createMutation = context === "platform" ? platformCreateMutation : officeCreateMutation;
  const updateMutation = context === "platform" ? platformUpdateMutation : officeUpdateMutation;

  const [label, setLabel] = useState(existingField?.label ?? "");
  const [key, setKey] = useState(existingField?.key ?? "");
  const [keyManuallyEdited, setKeyManuallyEdited] = useState(isEdit);
  const [type, setType] = useState<CustomFieldType>(existingField?.type ?? "text");
  const [required, setRequired] = useState(existingField?.required ?? false);
  const [options, setOptions] = useState<string[]>(existingField?.options ?? []);
  const [optionDraft, setOptionDraft] = useState("");
  const [sortOrder, setSortOrder] = useState(String(existingField?.sortOrder ?? nextSortOrder));
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const showOptions = isSelectCustomFieldType(type);
  const isSubmitting = createMutation.isPending || updateMutation.isPending;

  function handleLabelChange(nextLabel: string) {
    setLabel(nextLabel);
    if (!isEdit && !keyManuallyEdited) {
      setKey(slugifyCustomFieldKey(nextLabel));
    }
    setFieldErrors((prev) => ({ ...prev, label: "", key: "" }));
  }

  function handleAddOption() {
    const trimmed = optionDraft.trim();
    if (!trimmed) return;
    if (options.includes(trimmed)) {
      setFieldErrors((prev) => ({ ...prev, options: `Option "${trimmed}" is already added` }));
      return;
    }
    setOptions((prev) => [...prev, trimmed]);
    setOptionDraft("");
    setFieldErrors((prev) => ({ ...prev, options: "" }));
  }

  function handleRemoveOption(opt: string) {
    setOptions((prev) => prev.filter((o) => o !== opt));
    setFieldErrors((prev) => ({ ...prev, options: "" }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const nextErrors: Record<string, string> = {};

    const trimmedLabel = label.trim();
    if (!trimmedLabel) nextErrors.label = "Label is required";

    const trimmedKey = key.trim();
    if (!isEdit) {
      const keyCheck = CustomFieldKeySchema.safeParse(trimmedKey);
      if (!keyCheck.success) {
        nextErrors.key =
          keyCheck.error.issues[0]?.message ??
          "Key must start with a letter and contain lowercase letters, numbers or underscores";
      }
    }

    const finalOptions =
      showOptions && optionDraft.trim() && !options.includes(optionDraft.trim())
        ? [...options, optionDraft.trim()]
        : options;

    if (showOptions && finalOptions.length === 0) {
      nextErrors.options = "Add at least one option for select fields";
    }

    const parsedOrder = Number.parseInt(sortOrder, 10);
    if (Number.isNaN(parsedOrder) || parsedOrder < 0 || parsedOrder > 100_000) {
      nextErrors.sortOrder = "Sort order must be a whole number between 0 and 100000";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    try {
      if (isEdit && existingField) {
        await updateMutation.mutateAsync({
          fieldId: existingField.id,
          body: {
            label: trimmedLabel,
            required,
            sortOrder: parsedOrder,
            ...(showOptions ? { options: finalOptions } : {}),
          },
        });
        showToast(`Updated field "${trimmedLabel}"`, "success");
      } else {
        await createMutation.mutateAsync({
          entity,
          key: trimmedKey,
          label: trimmedLabel,
          type,
          required,
          sortOrder: parsedOrder,
          ...(showOptions ? { options: finalOptions } : {}),
        });
        showToast(`Added field "${trimmedLabel}"`, "success");
      }
      onClose();
    } catch (err) {
      const mapped = mapCustomFieldApiError(
        err,
        isEdit ? "Failed to update custom field" : "Failed to create custom field"
      );
      setFormError(mapped.formError);
      setFieldErrors(mapped.fieldErrors);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)}>
      <Stack direction="vertical" gap="4">
        {formError ? <Alert variant="danger" title="Unable to save field" description={formError} /> : null}

        <Input
          label="Label"
          required
          value={label}
          error={fieldErrors.label || undefined}
          placeholder="e.g. Fabric"
          onChange={(e) => handleLabelChange(e.target.value)}
        />

        {isEdit && existingField ? (
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <div className={styles.lockedField}>
              <span className={styles.lockedLabel}>Key (locked)</span>
              <span className={styles.lockedValue} data-testid="locked-field-key">
                <QrewIcon name="lock" size={12} />
                {existingField.key}
              </span>
            </div>
            <div className={styles.lockedField}>
              <span className={styles.lockedLabel}>Type (locked)</span>
              <span className={styles.lockedValue} data-testid="locked-field-type">
                <QrewIcon name="lock" size={12} />
                {existingField.type}
              </span>
            </div>
          </Grid>
        ) : (
          <Grid columns={{ base: 1, sm: 2 }} gap="3">
            <Input
              label="Key"
              required
              value={key}
              error={fieldErrors.key || undefined}
              hint="Lowercase letters, numbers, underscores"
              placeholder="e.g. fabric"
              onChange={(e) => {
                setKeyManuallyEdited(true);
                setKey(e.target.value);
                setFieldErrors((prev) => ({ ...prev, key: "" }));
              }}
            />
            <Select
              label="Type"
              value={type}
              options={[...CUSTOM_FIELD_TYPE_OPTIONS]}
              onChange={(e) => {
                setType(e.target.value as CustomFieldType);
                setFieldErrors((prev) => ({ ...prev, options: "" }));
              }}
            />
          </Grid>
        )}

        {showOptions ? (
          <div className={styles.optionsBox}>
            <div className={styles.optionAddRow}>
              <div className={styles.optionAddInput}>
                <Input
                  label="Options"
                  value={optionDraft}
                  placeholder="Enter an option (e.g. Cotton)"
                  onChange={(e) => setOptionDraft(e.target.value)}
                />
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={handleAddOption}>
                Add Option
              </Button>
            </div>
            {options.length > 0 ? (
              <div className={styles.optionChips}>
                {options.map((opt) => (
                  <span key={opt} className={styles.optionChip}>
                    {opt}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove option ${opt}`}
                      onClick={() => handleRemoveOption(opt)}
                    >
                      ×
                    </Button>
                  </span>
                ))}
              </div>
            ) : null}
            {fieldErrors.options ? (
              <p className={styles.fieldErrorText}>{fieldErrors.options}</p>
            ) : null}
          </div>
        ) : null}

        <Grid columns={{ base: 1, sm: 2 }} gap="3">
          <Input
            label="Sort Order"
            type="number"
            value={sortOrder}
            error={fieldErrors.sortOrder || undefined}
            onChange={(e) => setSortOrder(e.target.value)}
          />
          <Checkbox
            label="Required field"
            checked={required}
            onChange={(e) => setRequired(e.target.checked)}
          />
        </Grid>

        <div className={styles.modalFooter}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            {isEdit ? "Save Changes" : "Create Field"}
          </Button>
        </div>
      </Stack>
    </form>
  );
}
