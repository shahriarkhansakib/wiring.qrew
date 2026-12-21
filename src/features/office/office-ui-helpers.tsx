"use client";

import React from "react";
import { isApiError } from "@/api";
import {
  Alert,
  Button,
  Checkbox,
  ConfirmDialog,
  Input,
  Select,
  Textarea,
  type ConfirmDialogVariant,
  type DataTableColumn,
} from "@/components/ui";
import type {
  OfficeConfiguredFields,
  OfficeConfiguredFieldValue,
  OfficePageFieldConfigDto,
} from "@/contracts";
import { useTerms } from "@/lib/terms";
import styles from "./office-views.module.css";

export function extractApiErrors(error: unknown): {
  fieldErrors: Record<string, string>;
  formError: string | null;
} {
  if (!error) return { fieldErrors: {}, formError: null };
  if (isApiError(error)) {
    const fieldErrors: Record<string, string> = {};
    for (const detail of error.details ?? []) {
      if (detail.field && !fieldErrors[detail.field]) {
        fieldErrors[detail.field] = detail.message;
      }
    }
    const formError =
      Object.keys(fieldErrors).length === 0 || error.status !== 422 ? error.message : null;
    return { fieldErrors, formError };
  }
  return {
    fieldErrors: {},
    formError: error instanceof Error ? error.message : "Something went wrong",
  };
}

export function OfficeQueryErrorAlert({
  error,
  onRetry,
  title = "Failed to load records",
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const terms = useTerms();
  if (isApiError(error) && error.status === 403) {
    return (
      <Alert
        variant="danger"
        title="Access restricted"
        description={error.message || `You do not have permission to view this ${terms.office} section.`}
      />
    );
  }
  const message = error instanceof Error ? error.message : `Unable to load ${terms.office} data.`;
  return (
    <Alert
      variant="danger"
      title={title}
      description={message}
      action={
        onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        ) : undefined
      }
    />
  );
}

export interface MoneyConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  variant: ConfirmDialogVariant;
}

/** Shared confirmation dialog for money-moving office actions (disburse, void, restore). */
export function MoneyActionConfirmDialog({
  state,
  loading,
  onClose,
  onConfirm,
}: {
  state: MoneyConfirmState | null;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={Boolean(state)}
      onClose={onClose}
      onConfirm={onConfirm}
      title={state?.title ?? ""}
      description={state?.description ?? ""}
      confirmLabel={state?.confirmLabel ?? "Confirm"}
      variant={state?.variant ?? "default"}
      loading={loading}
    />
  );
}

function formatConfiguredCellValue(
  value: OfficeConfiguredFieldValue | undefined,
  type: OfficePageFieldConfigDto["type"]
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (type === "checkbox" || typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

/** Builds dynamic `<DataTable>` columns for every configured field with `showInTable: true`. */
export function buildConfiguredFieldColumns<T>(
  fieldConfigs: readonly OfficePageFieldConfigDto[],
  getFields: (row: T) => OfficeConfiguredFields
): DataTableColumn<T>[] {
  return fieldConfigs
    .filter((field) => field.showInTable)
    .map((field) => ({
      key: `field_${field.key}`,
      header: field.label,
      sortable: true,
      filterable: true,
      sortType: field.type === "number" ? "number" : field.type === "date" ? "date" : "string",
      filterValue: (row) => getFields(row)[field.key],
      sortValue: (row) => {
        const val = getFields(row)[field.key];
        return typeof val === "boolean" ? (val ? 1 : 0) : val;
      },
      render: (row, ctx) => {
        const formatted = formatConfiguredCellValue(getFields(row)[field.key], field.type);
        return formatted === "—" ? "—" : ctx.highlight(formatted);
      },
    }));
}

export function ConfiguredFieldsInputs({
  fieldConfigs,
  values,
  onChange,
  fieldErrors,
  disabled = false,
}: {
  fieldConfigs: readonly OfficePageFieldConfigDto[];
  values: OfficeConfiguredFields;
  onChange: (key: string, value: OfficeConfiguredFieldValue) => void;
  fieldErrors: Record<string, string>;
  disabled?: boolean;
}) {
  const formFields = fieldConfigs.filter((field) => field.showInForm);
  if (formFields.length === 0) return null;

  return (
    <>
      {formFields.map((field) => {
        const value = values[field.key];
        const error = fieldErrors[`fields.${field.key}`];
        if (field.type === "checkbox") {
          return (
            <Checkbox
              key={field.key}
              label={field.label}
              checked={Boolean(value)}
              disabled={disabled}
              error={error}
              onChange={(e) => onChange(field.key, e.target.checked)}
            />
          );
        }
        if (field.type === "select") {
          return (
            <Select
              key={field.key}
              label={field.label}
              required={field.required}
              disabled={disabled}
              error={error}
              value={typeof value === "string" ? value : ""}
              options={[
                { value: "", label: "Select..." },
                ...(field.options ?? []).map((opt) => ({ value: opt, label: opt })),
              ]}
              onChange={(e) => onChange(field.key, e.target.value)}
            />
          );
        }
        if (field.type === "textarea") {
          return (
            <Textarea
              key={field.key}
              label={field.label}
              required={field.required}
              disabled={disabled}
              error={error}
              placeholder={field.placeholder}
              value={typeof value === "string" ? value : ""}
              onChange={(e) => onChange(field.key, e.target.value)}
            />
          );
        }
        if (field.type === "number") {
          return (
            <Input
              key={field.key}
              type="number"
              label={field.label}
              required={field.required}
              disabled={disabled}
              error={error}
              placeholder={field.placeholder}
              value={typeof value === "number" ? String(value) : ""}
              onChange={(e) =>
                onChange(field.key, e.target.value === "" ? null : Number(e.target.value))
              }
            />
          );
        }
        return (
          <Input
            key={field.key}
            type={field.type === "date" ? "date" : field.type === "email" ? "email" : "text"}
            label={field.label}
            required={field.required}
            disabled={disabled}
            error={error}
            placeholder={field.placeholder}
            value={typeof value === "string" ? value : ""}
            onChange={(e) => onChange(field.key, e.target.value)}
          />
        );
      })}
    </>
  );
}

export function ServerPaginationBar({
  meta,
  page,
  onPageChange,
  itemLabel,
}: {
  meta: { page: number; totalPages: number; totalItems: number } | undefined;
  page: number;
  onPageChange: (nextPage: number) => void;
  itemLabel: string;
}) {
  if (!meta || meta.totalPages <= 1) return null;
  return (
    <div className={styles.toolbar}>
      <span className={styles.muted}>
        Page {meta.page} of {meta.totalPages} ({meta.totalItems} {itemLabel})
      </span>
      <div className={styles.actionsRow}>
        <Button
          size="sm"
          variant="secondary"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          Previous
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={page >= meta.totalPages}
          onClick={() => onPageChange(Math.min(meta.totalPages, page + 1))}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

export interface SelectedFileOption {
  id: string;
  label: string;
}

export function resolveSelectedFileOption(
  nextId: string,
  files: readonly { id: string; displayNumber: string; title: string }[],
  previous: SelectedFileOption | null
): SelectedFileOption | null {
  if (!nextId) return null;
  const match = files.find((f) => f.id === nextId);
  if (match) {
    return { id: match.id, label: `${match.displayNumber} — ${match.title}` };
  }
  return previous?.id === nextId ? previous : { id: nextId, label: nextId };
}

export function buildLinkedFileOptions(
  files: readonly { id: string; displayNumber: string; title: string }[],
  selectedFile: SelectedFileOption | null
): { value: string; label: string }[] {
  const options = files.map((f) => ({
    value: f.id,
    label: `${f.displayNumber} — ${f.title}`,
  }));
  const hasSelected =
    Boolean(selectedFile?.id) && files.some((f) => f.id === selectedFile?.id);
  return [
    { value: "", label: "None" },
    ...(selectedFile?.id && !hasSelected
      ? [{ value: selectedFile.id, label: selectedFile.label }]
      : []),
    ...options,
  ];
}
