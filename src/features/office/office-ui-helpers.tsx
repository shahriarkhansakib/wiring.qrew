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
} from "@/components/ui";
import type { OfficeConfiguredFields, OfficeConfiguredFieldValue } from "@/contracts";
import type { OfficeFieldConfig } from "@/lib/office-sections-config";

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
  if (isApiError(error) && error.status === 403) {
    return (
      <Alert
        variant="danger"
        title="Access restricted"
        description={error.message || "You do not have permission to view this office section."}
      />
    );
  }
  const message = error instanceof Error ? error.message : "Unable to load office data.";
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

export function ConfiguredFieldsInputs({
  fieldConfigs,
  values,
  onChange,
  fieldErrors,
  disabled = false,
}: {
  fieldConfigs: readonly OfficeFieldConfig[];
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
