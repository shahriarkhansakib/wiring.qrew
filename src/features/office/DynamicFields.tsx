"use client";

import React from "react";
import type { OfficeFieldConfig } from "@/lib/office-sections-config";
import type { CustomFieldValues } from "./ecommerce-data";

export function formatCustomFieldValue(
  field: OfficeFieldConfig,
  raw: string | number | boolean | undefined
): string {
  if (field.type === "checkbox") {
    return raw ? "Yes" : "No";
  }
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return "—";
  }
  return String(raw);
}

export function CustomFieldsFormInputs({
  fields,
  values,
  onChange,
  idPrefix,
}: {
  fields: OfficeFieldConfig[];
  values: CustomFieldValues;
  onChange: (key: string, value: string | number | boolean) => void;
  idPrefix: string;
}) {
  const customFormFields = fields.filter((f) => !f.isSystem && f.showInForm);
  if (customFormFields.length === 0) return null;

  return (
    <>
      {customFormFields.map((field) => {
        const inputId = `${idPrefix}-cf-${field.key}`;
        const value = values[field.key];
        const isFull = field.type === "textarea";

        if (field.type === "checkbox") {
          return (
            <div key={field.key} className="form-group ec-form-full">
              <label
                htmlFor={inputId}
                style={{ display: "inline-flex", alignItems: "center", gap: "8px", cursor: "pointer" }}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  checked={Boolean(value)}
                  onChange={(e) => onChange(field.key, e.target.checked)}
                />
                <span className="form-label" style={{ margin: 0 }}>
                  {field.label}
                  {field.required ? " *" : ""}
                </span>
              </label>
            </div>
          );
        }

        if (field.type === "textarea") {
          return (
            <div key={field.key} className={`form-group${isFull ? " ec-form-full" : ""}`}>
              <label className="form-label" htmlFor={inputId}>
                {field.label}
                {field.required ? " *" : ""}
              </label>
              <textarea
                id={inputId}
                className="form-textarea"
                rows={2}
                required={field.required}
                placeholder={field.placeholder || ""}
                value={String(value ?? "")}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            </div>
          );
        }

        if (field.type === "select") {
          const opts = field.options || [];
          return (
            <div key={field.key} className="form-group">
              <label className="form-label" htmlFor={inputId}>
                {field.label}
                {field.required ? " *" : ""}
              </label>
              <select
                id={inputId}
                className="form-select"
                required={field.required}
                value={String(value ?? "")}
                onChange={(e) => onChange(field.key, e.target.value)}
              >
                <option value="">Select {field.label}</option>
                {opts.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          );
        }

        return (
          <div key={field.key} className="form-group">
            <label className="form-label" htmlFor={inputId}>
              {field.label}
              {field.required ? " *" : ""}
            </label>
            <input
              id={inputId}
              className="form-input"
              type={field.type === "number" ? "number" : field.type}
              required={field.required}
              placeholder={field.placeholder || ""}
              value={String(value ?? "")}
              onChange={(e) =>
                onChange(
                  field.key,
                  field.type === "number" && e.target.value !== ""
                    ? Number(e.target.value)
                    : e.target.value
                )
              }
            />
          </div>
        );
      })}
    </>
  );
}

export function CustomFieldsDetailsGrid({
  fields,
  values,
}: {
  fields: OfficeFieldConfig[];
  values?: CustomFieldValues;
}) {
  const customDetailFields = fields.filter((f) => !f.isSystem && f.showInDetails);
  if (customDetailFields.length === 0) return null;

  return (
    <div className="ec-detail-grid" style={{ marginTop: "12px" }}>
      {customDetailFields.map((field) => (
        <section key={field.key} className="ec-detail-section">
          <h4>{field.label}</h4>
          <span>{formatCustomFieldValue(field, values?.[field.key])}</span>
        </section>
      ))}
    </div>
  );
}
