"use client";

import React, { useState } from "react";
import { Button, Input, Modal, Select } from "@/components/ui";
import type { InvoiceField } from "@/lib/formula";
import { BUILT_IN_FILE_FIELDS, type HeaderCell, type HeaderSource } from "@/lib/invoice-file-values";
import type { ClientFieldOption, FileFieldOption } from "./types";
import styles from "./InvoiceDocumentEditor.module.css";

interface HeaderCellModalProps {
  open: boolean;
  cell: HeaderCell | null;
  clientFields?: readonly ClientFieldOption[];
  /** Set for a `file` document only: offers the "File field" source. */
  fileFields?: readonly FileFieldOption[];
  onClose: () => void;
  onSave: (label: string, source: HeaderSource) => void;
}

const SOURCE_KINDS = [
  { value: "empty", label: "Empty" },
  { value: "text", label: "Fixed text" },
  { value: "input", label: "Typed per invoice" },
  { value: "client", label: "Client field" },
  { value: "invoice", label: "Invoice field" },
];

const INVOICE_FIELD_OPTIONS: { value: InvoiceField; label: string }[] = [
  { value: "number", label: "Invoice number" },
  { value: "issue_date", label: "Issue date" },
  { value: "due_date", label: "Due date" },
  { value: "payment_terms", label: "Payment terms" },
  { value: "exchange_rate", label: "Exchange rate" },
];

const DEFAULT_CLIENT_FIELDS: ClientFieldOption[] = [
  { key: "name", label: "Client name" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
];

function HeaderCellModalForm({
  cell,
  clientFields,
  fileFields,
  onClose,
  onSave,
}: {
  cell: HeaderCell;
  clientFields?: readonly ClientFieldOption[];
  fileFields?: readonly FileFieldOption[];
  onClose: () => void;
  onSave: (label: string, source: HeaderSource) => void;
}) {
  const [label, setLabel] = useState(cell.label);
  const [kind, setKind] = useState<HeaderSource["kind"]>(cell.source.kind);
  const [textValue, setTextValue] = useState(cell.source.kind === "text" ? cell.source.text : "");
  const [inputType, setInputType] = useState<"text" | "number" | "date">(
    cell.source.kind === "input" ? cell.source.type : "text",
  );
  const [defaultValue, setDefaultValue] = useState(
    cell.source.kind === "input" ? cell.source.defaultValue : "",
  );
  const [clientField, setClientField] = useState(
    cell.source.kind === "client" ? cell.source.field : "name",
  );
  const [fileField, setFileField] = useState(
    cell.source.kind === "file" ? cell.source.field : "number",
  );
  const [invoiceField, setInvoiceField] = useState<InvoiceField>(
    cell.source.kind === "invoice" ? cell.source.field : "number",
  );

  const clientOptions = (clientFields && clientFields.length > 0 ? clientFields : DEFAULT_CLIENT_FIELDS).map(
    (f) => ({ value: f.key, label: f.label }),
  );

  const sourceKinds = fileFields
    ? [...SOURCE_KINDS, { value: "file", label: "File field" }]
    : SOURCE_KINDS;
  const fileOptions = [...BUILT_IN_FILE_FIELDS, ...(fileFields ?? [])].map((f) => ({
    value: f.key,
    label: f.label,
  }));
  if (!fileOptions.some((o) => o.value === fileField)) {
    fileOptions.push({ value: fileField, label: fileField });
  }

  const handleSave = () => {
    let source: HeaderSource;
    switch (kind) {
      case "empty":
        source = { kind: "empty" };
        break;
      case "text":
        source = { kind: "text", text: textValue };
        break;
      case "input":
        source = { kind: "input", type: inputType, defaultValue };
        break;
      case "client":
        source = { kind: "client", field: clientField.trim() || "name" };
        break;
      case "file":
        source = { kind: "file", field: fileField };
        break;
      case "invoice":
        source = { kind: "invoice", field: invoiceField };
        break;
    }
    onSave(label.trim(), source);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit header cell"
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSave}>
            Save cell
          </Button>
        </>
      }
    >
      <div className={styles.modalGrid}>
        <Input
          label="Label"
          size="sm"
          value={label}
          placeholder="e.g. Client, VAT No., Reference"
          onChange={(e) => setLabel(e.target.value)}
        />
        <Select
          label="Source"
          size="sm"
          options={sourceKinds}
          value={kind}
          onChange={(e) => setKind(e.target.value as HeaderSource["kind"])}
        />

        {kind === "text" ? (
          <div className={styles.modalFull}>
            <Input
              label="Fixed text"
              size="sm"
              value={textValue}
              placeholder="Printed on every invoice"
              onChange={(e) => setTextValue(e.target.value)}
            />
          </div>
        ) : null}

        {kind === "input" ? (
          <>
            <Select
              label="Input type"
              size="sm"
              options={[
                { value: "text", label: "Text" },
                { value: "number", label: "Number (usable in formulas)" },
                { value: "date", label: "Date" },
              ]}
              value={inputType}
              onChange={(e) => setInputType(e.target.value as "text" | "number" | "date")}
            />
            <Input
              label="Default value"
              size="sm"
              type={inputType === "date" ? "date" : "text"}
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
            />
          </>
        ) : null}

        {kind === "client" ? (
          <div className={styles.modalFull}>
            <Select
              label="Client field"
              size="sm"
              options={clientOptions}
              value={clientField}
              onChange={(e) => setClientField(e.target.value)}
            />
          </div>
        ) : null}

        {kind === "file" ? (
          <div className={styles.modalFull}>
            <Select
              label="File field"
              size="sm"
              options={fileOptions}
              value={fileField}
              onChange={(e) => setFileField(e.target.value)}
            />
          </div>
        ) : null}

        {kind === "invoice" ? (
          <div className={styles.modalFull}>
            <Select
              label="Invoice field"
              size="sm"
              options={INVOICE_FIELD_OPTIONS}
              value={invoiceField}
              onChange={(e) => setInvoiceField(e.target.value as InvoiceField)}
            />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

export function HeaderCellModal({
  open,
  cell,
  clientFields,
  fileFields,
  onClose,
  onSave,
}: HeaderCellModalProps) {
  if (!open || !cell) return null;
  return (
    <HeaderCellModalForm
      key={cell.id}
      cell={cell}
      clientFields={clientFields}
      fileFields={fileFields}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
