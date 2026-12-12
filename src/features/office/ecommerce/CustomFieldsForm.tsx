"use client";

import React, { useMemo } from "react";
import { Checkbox, Grid, Input, Select, Stack, Textarea } from "@/components/ui";
import type { FieldDefinitionDto } from "@/contracts";

export interface CustomFieldsFormProps {
  readonly definitions: readonly FieldDefinitionDto[];
  readonly values: Readonly<Record<string, unknown>>;
  readonly onChange: (next: Record<string, unknown>) => void;
  readonly errors?: Readonly<Record<string, string>>;
  /** Prefix used in API `details[].field` (default `"fields"` -> matches `"fields.<key>"`). */
  readonly errorPrefix?: string;
  readonly disabled?: boolean;
  readonly title?: string;
}

/**
 * Shared dynamic custom-fields renderer driven by Qrew's `GET .../field-definitions` response.
 * Renders every `CustomFieldType` sorted by `sortOrder`, returns `null` when there are no active
 * definitions, and maps `422 details[field="fields.<key>"]` errors directly onto inputs.
 * Reused across Products, Variants (#136), and Customers (#137).
 */
export function CustomFieldsForm({
  definitions,
  values,
  onChange,
  errors,
  errorPrefix = "fields",
  disabled = false,
  title,
}: CustomFieldsFormProps) {
  const activeDefinitions = useMemo(
    () =>
      definitions
        .filter((d) => d.retiredAt === null)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [definitions]
  );

  if (activeDefinitions.length === 0) return null;

  function setFieldValue(key: string, value: unknown) {
    onChange({ ...values, [key]: value });
  }

  function getFieldError(key: string): string | undefined {
    if (!errors) return undefined;
    return errors[`${errorPrefix}.${key}`] ?? errors[key];
  }

  return (
    <Stack direction="vertical" gap="3">
      {title ? <h4>{title}</h4> : null}
      <Grid columns={{ base: 1, sm: 2 }} gap="3">
        {activeDefinitions.map((def) => {
          const raw = values[def.key];
          const error = getFieldError(def.key);

          if (def.type === "checkbox") {
            return (
              <Checkbox
                key={def.id}
                label={def.label}
                checked={Boolean(raw)}
                disabled={disabled}
                error={error}
                onChange={(e) => setFieldValue(def.key, e.target.checked)}
              />
            );
          }

          if (def.type === "textarea") {
            return (
              <Textarea
                key={def.id}
                label={def.label}
                required={def.required}
                disabled={disabled}
                error={error}
                rows={2}
                value={typeof raw === "string" ? raw : ""}
                onChange={(e) => setFieldValue(def.key, e.target.value || null)}
              />
            );
          }

          if (def.type === "select") {
            return (
              <Select
                key={def.id}
                label={def.label}
                required={def.required}
                disabled={disabled}
                error={error}
                value={typeof raw === "string" ? raw : ""}
                options={[
                  { value: "", label: `Select ${def.label}` },
                  ...def.options.map((opt) => ({ value: opt, label: opt })),
                ]}
                onChange={(e) => setFieldValue(def.key, e.target.value || null)}
              />
            );
          }

          if (def.type === "multiselect") {
            const selected = Array.isArray(raw)
              ? raw.filter((v): v is string => typeof v === "string")
              : [];
            return (
              <Stack key={def.id} direction="vertical" gap="1">
                <span>
                  {def.label}
                  {def.required ? " *" : ""}
                </span>
                <Stack direction="horizontal" gap="2" wrap>
                  {def.options.map((opt) => {
                    const checked = selected.includes(opt);
                    return (
                      <Checkbox
                        key={opt}
                        label={opt}
                        checked={checked}
                        disabled={disabled}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...selected, opt]
                            : selected.filter((item) => item !== opt);
                          setFieldValue(def.key, next);
                        }}
                      />
                    );
                  })}
                </Stack>
                {error ? <span role="alert">{error}</span> : null}
              </Stack>
            );
          }

          if (def.type === "number") {
            return (
              <Input
                key={def.id}
                label={def.label}
                type="number"
                step="any"
                required={def.required}
                disabled={disabled}
                error={error}
                value={typeof raw === "number" ? String(raw) : ""}
                onChange={(e) => {
                  const text = e.target.value.trim();
                  if (!text) {
                    setFieldValue(def.key, null);
                    return;
                  }
                  const num = Number(text);
                  setFieldValue(def.key, Number.isNaN(num) ? text : num);
                }}
              />
            );
          }

          const inputType =
            def.type === "date" || def.type === "email" || def.type === "url" || def.type === "tel"
              ? def.type
              : "text";

          return (
            <Input
              key={def.id}
              label={def.label}
              type={inputType}
              required={def.required}
              disabled={disabled}
              error={error}
              value={typeof raw === "string" ? raw : ""}
              onChange={(e) => setFieldValue(def.key, e.target.value || null)}
            />
          );
        })}
      </Grid>
    </Stack>
  );
}
