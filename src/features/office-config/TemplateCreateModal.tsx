"use client";

import React, { useState } from "react";
import { isApiError } from "@/api";
import { Alert, Button, Input, Select, Stack, Textarea } from "@/components/ui";
import type { CreateInvoiceTemplateRequest } from "@/contracts";
import styles from "./StudioModals.module.css";

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  BDT: "৳",
  EUR: "€",
  GBP: "£",
  SGD: "S$",
  AED: "AED",
};

interface CreateTemplateModalProps {
  defaultName: string;
  defaultCode: string;
  onCancel: () => void;
  onCreate: (payload: CreateInvoiceTemplateRequest) => Promise<void>;
}

export function CreateTemplateModalContent({
  defaultName,
  defaultCode,
  onCancel,
  onCreate,
}: CreateTemplateModalProps) {
  const [name, setName] = useState(defaultName);
  const [type, setType] = useState("custom");
  const [code, setCode] = useState(defaultCode);
  const [currency, setCurrency] = useState("USD");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const resolvedName = name.trim();
    const resolvedCode = code.trim();
    if (!resolvedName) {
      setFieldErrors({ name: "Template name is required." });
      return;
    }
    if (!resolvedCode) {
      setFieldErrors({ code: "Document index code is required." });
      return;
    }

    const currencySymbol = CURRENCY_SYMBOLS[currency] || "$";
    const headerFields = [
      { key: "NAME", label: "Name", value: `${resolvedName} Operation` },
      { key: "STATUS", label: "Status", value: "Active" },
      { key: "CLIENTID", label: "Client", value: "" },
      { key: "TERMINAL", label: "Terminal", value: "" },
      { key: "VOYAGE_NO", label: "Voyage No", value: "" },
      { key: "PORT", label: "Port", value: "" },
      { key: "ARRIVAL", label: "Arrival", value: "" },
      { key: "NRT", label: "NRT", value: "" },
      { key: "BERTHING", label: "Berthing", value: "" },
      { key: "GRT", label: "GRT", value: "" },
      { key: "DEPARTURE", label: "Departure", value: "" },
      { key: "NAME_OF_VESSEL", label: "Name Of Vessel", value: "" },
    ];

    setSubmitting(true);
    try {
      await onCreate({
        name: resolvedName,
        type,
        tag: type.toUpperCase(),
        code: resolvedCode,
        description: description.trim() || "Custom invoice template",
        status: "Active",
        currency,
        currencySymbol,
        headerFields,
        globalConstants: {
          DOLLAR_RATE: 121,
          PORT_DUES_PER_GRT: 0.31,
          SOURCE_TAX_RATE: 0.08,
        },
        localConstants: {},
        sections: [
          {
            id: "sec_1",
            title: "Section 1: Service Operations",
            color: "green",
            rows: [
              {
                id: `r1_${Date.now().toString(36)}`,
                token: "SERVICE_BASE",
                name: "Base Operational Service",
                equation: "1000",
                sl: 1,
                editable: "NOT EDITABLE",
              },
            ],
            charges: [],
            subtotal: { token: "SEC1_TOTAL", label: "Section Total", equation: "= SERVICE_BASE" },
          },
        ],
        grandTotal: {
          token: "GRAND_TOTAL",
          label: "TOTAL",
          equation: "= SEC1_TOTAL",
        },
      });
    } catch (err) {
      if (isApiError(err)) {
        const knownFields = new Set(["name", "type", "code", "currency", "description"]);
        const nextFieldErrors: Record<string, string> = {};
        const unmapped: string[] = [];
        for (const detail of err.details ?? []) {
          if (detail.field && knownFields.has(detail.field)) {
            nextFieldErrors[detail.field] = detail.message;
          } else if (detail.message) {
            unmapped.push(detail.message);
          }
        }
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors);
        }
        if (unmapped.length > 0 || Object.keys(nextFieldErrors).length === 0) {
          setFormError(unmapped[0] ?? err.message);
        }
      } else {
        setFormError("Unable to create template. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          {formError ? <Alert variant="danger" title="Unable to create template" description={formError} /> : null}

          <Input
            id="new-tpl-name"
            label="Template Name"
            required
            value={name}
            error={fieldErrors.name}
            onChange={(e) => {
              setName(e.target.value);
              setFieldErrors((prev) => ({ ...prev, name: "" }));
            }}
            placeholder="e.g. Chittagong Port PDA"
            autoFocus
          />

          <div className={styles.formGrid}>
            <div className={styles.formColFlex}>
              <Select
                id="new-tpl-type"
                label="Type"
                required
                value={type}
                error={fieldErrors.type}
                onChange={(e) => setType(e.target.value)}
                options={[
                  { value: "custom", label: "Custom" },
                  { value: "standard", label: "Standard" },
                ]}
              />
            </div>
            <div className={styles.formColWide}>
              <Input
                id="new-tpl-code"
                label="Index (Document Indexing)"
                required
                className={styles.monoInput}
                value={code}
                error={fieldErrors.code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, code: "" }));
                }}
              />
            </div>
          </div>

          <Select
            id="new-tpl-currency"
            label="Default Currency"
            required
            value={currency}
            error={fieldErrors.currency}
            onChange={(e) => setCurrency(e.target.value)}
            options={[
              { value: "USD", label: "USD ($)" },
              { value: "BDT", label: "BDT (৳)" },
              { value: "EUR", label: "EUR (€)" },
              { value: "GBP", label: "GBP (£)" },
              { value: "SGD", label: "SGD (S$)" },
              { value: "AED", label: "AED (AED)" },
            ]}
          />

          <Textarea
            id="new-tpl-desc"
            label="Description"
            rows={3}
            value={description}
            error={fieldErrors.description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the purpose, scope, or usage of this template..."
          />
        </Stack>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" id="btn-submit-create-tpl" loading={submitting}>
          Create &amp; Open Builder
        </Button>
      </div>
    </form>
  );
}
