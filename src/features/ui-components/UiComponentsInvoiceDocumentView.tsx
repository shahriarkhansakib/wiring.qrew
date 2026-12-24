"use client";

import React, { useState } from "react";
import {
  ALL_CAPABILITIES,
  INVOICE_EDITOR_CAPABILITIES,
  InvoiceDocumentEditor,
  READ_ONLY_CAPABILITIES,
  type InvoiceDocumentCapabilities,
  type InvoiceDocumentValues,
} from "@/components/invoice-document";
import { Button, Checkbox, PageHeader, SegmentedPills } from "@/components/ui";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import {
  createSampleInvoiceDocument,
  createStressTestDocument,
} from "./invoice-document/sample-invoice-document";
import styles from "./UiComponentsInvoiceDocumentView.module.css";

type PresetMode = "template" | "invoice" | "readonly" | "custom";

const CAPABILITY_LABELS: { key: keyof InvoiceDocumentCapabilities; label: string }[] = [
  { key: "headerFields", label: "Header fields" },
  { key: "rows", label: "Rows" },
  { key: "reservedRows", label: "Reserved rows" },
  { key: "oneOffRows", label: "One-off rows" },
  { key: "arrange", label: "Arrange" },
  { key: "formulas", label: "Formulas" },
  { key: "sections", label: "Sections" },
  { key: "columns", label: "Columns" },
  { key: "constants", label: "Constants" },
  { key: "values", label: "Values" },
];

export function UiComponentsInvoiceDocumentView() {
  const [doc, setDoc] = useState<InvoiceDocument>(() => createSampleInvoiceDocument());
  const [values, setValues] = useState<InvoiceDocumentValues>(() => ({
    currency: "USD",
    minorDigits: 2,
    kind: "general",
    headerValues: {
      "01890000-0000-7000-8000-000000000003": "Acme Freight Co.",
      "01890000-0000-7000-8000-000000000004": "PO-2026-041",
    },
    invoiceFields: {
      number: "INV-2026-0042",
      issue_date: "2026-12-21",
      due_date: "2027-01-20",
      payment_terms: "Net 30",
      exchange_rate: "1.0",
    },
  }));
  const [presetMode, setPresetMode] = useState<PresetMode>("template");
  const [customCaps, setCustomCaps] = useState<InvoiceDocumentCapabilities>(ALL_CAPABILITIES);

  const activeCaps: InvoiceDocumentCapabilities =
    presetMode === "template"
      ? ALL_CAPABILITIES
      : presetMode === "invoice"
        ? INVOICE_EDITOR_CAPABILITIES
        : presetMode === "readonly"
          ? READ_ONLY_CAPABILITIES
          : customCaps;

  return (
    <div className={styles.pageWrap}>
      <PageHeader
        title="Invoice Document Editor"
        description="Shared editor for Qrew invoice templates and invoices, backed by @/lib/formula."
      />

      <div className={styles.controlsCard}>
        <div className={styles.controlsTop}>
          <SegmentedPills
            activeId={presetMode}
            onChange={(val) => setPresetMode(val as PresetMode)}
            options={[
              { id: "template", label: "Template builder" },
              { id: "invoice", label: "Invoice editor" },
              { id: "readonly", label: "Read-only" },
              { id: "custom", label: "Custom" },
            ]}
          />

          <div className={styles.presetRow}>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDoc(createStressTestDocument(300))}
            >
              Load 300 rows
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setDoc(createSampleInvoiceDocument())}
            >
              Reset sample
            </Button>
          </div>
        </div>

        {presetMode === "custom" ? (
          <div className={styles.capGrid}>
            {CAPABILITY_LABELS.map(({ key, label }) => (
              <Checkbox
                key={key}
                label={label}
                checked={customCaps[key]}
                onChange={(e) =>
                  setCustomCaps((prev) => ({ ...prev, [key]: e.target.checked }))
                }
              />
            ))}
          </div>
        ) : null}
      </div>

      <InvoiceDocumentEditor
        document={doc}
        onChange={setDoc}
        values={values}
        onChangeValues={setValues}
        capabilities={activeCaps}
      />
    </div>
  );
}
