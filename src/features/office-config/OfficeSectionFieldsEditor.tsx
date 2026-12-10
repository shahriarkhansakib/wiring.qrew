"use client";

import React, { useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Grid,
  Input,
  QrewIcon,
  Section,
  Select,
  Stack,
} from "@/components/ui";
import type {
  OfficePageConfigDto,
  OfficePageFieldConfigDto,
  OfficeRenamedFieldSummary,
} from "@/contracts";
import { sanitizeFieldKey, type OfficeFieldType } from "@/lib/office-sections-config";
import styles from "./OfficeConfigShared.module.css";
import {
  buildUniqueFieldKey,
  FIELD_TYPES,
  parseSelectOptions,
} from "./office-section-config-meta";

type PageUpdater = (
  updater: Partial<OfficePageConfigDto> | ((current: OfficePageConfigDto) => OfficePageConfigDto)
) => void;

interface OfficeSectionFieldsEditorProps {
  page: OfficePageConfigDto;
  renamedFields: OfficeRenamedFieldSummary[];
  updatePage: PageUpdater;
  onDiscardRenames: () => void;
}

export function OfficeSectionFieldsEditor({
  page,
  renamedFields,
  updatePage,
  onDiscardRenames,
}: OfficeSectionFieldsEditorProps) {
  const { showToast } = useUiFeedback();

  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldKey, setNewFieldKey] = useState("");
  const [newFieldType, setNewFieldType] = useState<OfficeFieldType>("text");
  const [newFieldOptions, setNewFieldOptions] = useState("");
  const [newFieldPlaceholder, setNewFieldPlaceholder] = useState("");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldTable, setNewFieldTable] = useState(true);
  const [newFieldForm, setNewFieldForm] = useState(true);
  const [newFieldDetails, setNewFieldDetails] = useState(true);

  function handleFieldPatch(index: number, patch: Partial<OfficePageFieldConfigDto>) {
    updatePage((current) => ({
      ...current,
      fields: current.fields.map((field, idx) => (idx === index ? { ...field, ...patch } : field)),
    }));
  }

  function handleMoveField(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= page.fields.length) return;
    updatePage((current) => {
      const next = [...current.fields];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...current, fields: next };
    });
  }

  function handleRemoveField(index: number) {
    const field = page.fields[index];
    if (!field || field.isSystem) return;
    updatePage((current) => ({
      ...current,
      fields: current.fields.filter((_, idx) => idx !== index),
    }));
    showToast(`Removed field "${field.label}".`, "success");
  }

  function handleAddField(e: React.FormEvent) {
    e.preventDefault();
    const label = newFieldLabel.trim();
    if (!label) {
      showToast("Enter a field label first.", "warning");
      return;
    }

    const uniqueKey = buildUniqueFieldKey(
      newFieldKey || label,
      page.fields.map((f) => f.key)
    );

    const parsedOptions =
      newFieldType === "select" ? parseSelectOptions(newFieldOptions) : undefined;

    if (newFieldType === "select" && (!parsedOptions || parsedOptions.length === 0)) {
      showToast("Enter at least one comma-separated option for a Dropdown field.", "warning");
      return;
    }

    const created: OfficePageFieldConfigDto = {
      key: uniqueKey,
      label,
      type: newFieldType,
      placeholder: newFieldPlaceholder.trim() || undefined,
      options: parsedOptions,
      required: newFieldRequired,
      showInTable: newFieldTable,
      showInForm: newFieldForm,
      showInDetails: newFieldDetails,
      isSystem: false,
    };

    updatePage((current) => ({
      ...current,
      fields: [...current.fields, created],
    }));

    setNewFieldLabel("");
    setNewFieldKey("");
    setNewFieldType("text");
    setNewFieldOptions("");
    setNewFieldPlaceholder("");
    setNewFieldRequired(false);
    setNewFieldTable(true);
    setNewFieldForm(true);
    setNewFieldDetails(true);
    showToast(`Added custom field "${label}" to ${page.title}.`, "success");
  }

  return (
    <Section
      variant="surface"
      headingLevel="h2"
      title="Fields, Columns & Custom Attributes"
      description="Rename any column/input label, toggle visibility in tables, forms, and detail views, reorder fields, or add new custom fields."
    >
      <Stack direction="vertical" gap="4">
        {renamedFields.length > 0 ? (
          <Alert
            variant="warning"
            title="Notice: Changing field name(s) will delete previous data for those fields"
            description={`Renamed: ${renamedFields
              .map((r) => `"${r.oldLabel}" -> "${r.newLabel || "(empty)"}"`)
              .join(", ")}. Existing table values for these field(s) will be cleared on publish to keep data consistent.`}
            action={
              <Button size="sm" variant="secondary" onClick={onDiscardRenames}>
                Discard
              </Button>
            }
          />
        ) : null}

        <div className={styles.tableScroll}>
          <table className={styles.fieldsTable}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Field Label</th>
                <th>Key &amp; Type</th>
                <th>Placeholder</th>
                <th>Table</th>
                <th>Form</th>
                <th>Details</th>
                <th>Required</th>
                <th>Remove</th>
              </tr>
            </thead>
            <tbody>
              {page.fields.map((field, idx) => (
                <tr key={field.key}>
                  <td>
                    <Stack direction="horizontal" gap="1">
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        title="Move up"
                        aria-label={`Move ${field.label} up`}
                        disabled={idx === 0}
                        onClick={() => handleMoveField(idx, -1)}
                      >
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        title="Move down"
                        aria-label={`Move ${field.label} down`}
                        disabled={idx === page.fields.length - 1}
                        onClick={() => handleMoveField(idx, 1)}
                      >
                        ↓
                      </Button>
                    </Stack>
                  </td>
                  <td>
                    <Input
                      size="sm"
                      containerClassName={styles.compactInputCell}
                      aria-label={`Label for ${field.key}`}
                      value={field.label}
                      onChange={(e) => handleFieldPatch(idx, { label: e.target.value })}
                    />
                  </td>
                  <td>
                    <div className={styles.fieldKeyMeta}>
                      <Badge variant="mono">{field.key}</Badge>
                      <span className={styles.typeTag}>
                        {field.type}
                        {field.isSystem ? " · core" : " · custom"}
                      </span>
                    </div>
                    {!field.isSystem && field.type === "select" ? (
                      <Input
                        size="sm"
                        containerClassName={styles.selectOptionsInput}
                        aria-label={`Options for ${field.key}`}
                        value={(field.options || []).join(", ")}
                        placeholder="Comma-separated options"
                        onChange={(e) =>
                          handleFieldPatch(idx, {
                            options: parseSelectOptions(e.target.value),
                          })
                        }
                      />
                    ) : null}
                  </td>
                  <td>
                    <Input
                      size="sm"
                      containerClassName={styles.compactInputCell}
                      aria-label={`Placeholder for ${field.key}`}
                      value={field.placeholder || ""}
                      placeholder="Optional hint"
                      onChange={(e) => handleFieldPatch(idx, { placeholder: e.target.value })}
                    />
                  </td>
                  <td>
                    <Checkbox
                      label=""
                      aria-label={`Show ${field.label} in table`}
                      checked={field.showInTable}
                      onChange={(e) => handleFieldPatch(idx, { showInTable: e.target.checked })}
                    />
                  </td>
                  <td>
                    <Checkbox
                      label=""
                      aria-label={`Show ${field.label} in form`}
                      checked={field.showInForm}
                      onChange={(e) => handleFieldPatch(idx, { showInForm: e.target.checked })}
                    />
                  </td>
                  <td>
                    <Checkbox
                      label=""
                      aria-label={`Show ${field.label} in details`}
                      checked={field.showInDetails}
                      onChange={(e) => handleFieldPatch(idx, { showInDetails: e.target.checked })}
                    />
                  </td>
                  <td>
                    <Checkbox
                      label=""
                      aria-label={`Require ${field.label}`}
                      checked={field.required}
                      onChange={(e) => handleFieldPatch(idx, { required: e.target.checked })}
                    />
                  </td>
                  <td>
                    {field.isSystem ? (
                      <Badge variant="neutral">Core</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="danger-soft"
                        iconOnly
                        title={`Delete ${field.label}`}
                        aria-label={`Delete ${field.label}`}
                        onClick={() => handleRemoveField(idx)}
                      >
                        <QrewIcon name="trash" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form className={styles.addFieldPanel} onSubmit={handleAddField}>
          <h3 className={styles.addFieldHeading}>Add Custom Field</h3>
          <Stack direction="vertical" gap="3">
            <Grid columns={{ base: 1, sm: 2, lg: 4 }} gap="3">
              <Input
                id="oc-new-field-label"
                label="Field Label *"
                placeholder="e.g. Loyalty Tier"
                value={newFieldLabel}
                onChange={(e) => {
                  setNewFieldLabel(e.target.value);
                  if (!newFieldKey) setNewFieldKey("");
                }}
              />
              <Input
                id="oc-new-field-key"
                label="Field Key (auto if empty)"
                placeholder={sanitizeFieldKey(newFieldLabel || "custom_field")}
                value={newFieldKey}
                onChange={(e) => setNewFieldKey(e.target.value)}
              />
              <Select
                id="oc-new-field-type"
                label="Input Type"
                value={newFieldType}
                options={FIELD_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                onChange={(e) => setNewFieldType(e.target.value as OfficeFieldType)}
              />
              <Input
                id="oc-new-field-placeholder"
                label="Placeholder"
                placeholder="Optional placeholder"
                value={newFieldPlaceholder}
                onChange={(e) => setNewFieldPlaceholder(e.target.value)}
              />
            </Grid>

            {newFieldType === "select" ? (
              <Input
                id="oc-new-field-options"
                label="Dropdown Options (comma-separated) *"
                placeholder="e.g. Bronze, Silver, Gold"
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
              />
            ) : null}

            <Stack direction="horizontal" justify="between" align="center" wrap gap="3">
              <Stack direction="horizontal" wrap gap="4">
                <Checkbox
                  label="Show in Table"
                  checked={newFieldTable}
                  onChange={(e) => setNewFieldTable(e.target.checked)}
                />
                <Checkbox
                  label="Show in Form"
                  checked={newFieldForm}
                  onChange={(e) => setNewFieldForm(e.target.checked)}
                />
                <Checkbox
                  label="Show in Details"
                  checked={newFieldDetails}
                  onChange={(e) => setNewFieldDetails(e.target.checked)}
                />
                <Checkbox
                  label="Required"
                  checked={newFieldRequired}
                  onChange={(e) => setNewFieldRequired(e.target.checked)}
                />
              </Stack>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                leftIcon={<QrewIcon name="plus" />}
              >
                Add Field
              </Button>
            </Stack>
          </Stack>
        </form>
      </Stack>
    </Section>
  );
}
