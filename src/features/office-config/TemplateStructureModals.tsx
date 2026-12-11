"use client";

import React, { useState } from "react";
import { Button, Input, Select, Stack } from "@/components/ui";
import { DAGFormulaEngine, sanitizeToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, TemplateCharge, TemplateRow, TemplateSection } from "@/lib/types";
import { cloneTemplate } from "./header-grid";
import styles from "./StudioModals.module.css";

interface AddRowModalProps {
  template: InvoiceTemplate;
  sectionId: string;
  sectionTitle: string;
  onCancel: () => void;
  onAdd: (nextTemplate: InvoiceTemplate, newRow: TemplateRow) => void;
}

export function AddRowModalContent({
  template,
  sectionId,
  sectionTitle,
  onCancel,
  onAdd,
}: AddRowModalProps) {
  const rowCount = (template.sections || []).reduce((acc, s) => acc + (s.rows || []).length, 0) + 1;
  const defaultToken = `ROW_${rowCount}`;

  const [name, setName] = useState("");
  const [token, setToken] = useState(defaultToken);
  const [tokenTouched, setTokenTouched] = useState(false);
  const [editable, setEditable] = useState<"EDITABLE" | "FIXED">("EDITABLE");
  const [equation, setEquation] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanToken = sanitizeToken(token, "");
    if (!cleanName) {
      setError("Please enter a row name.");
      return;
    }
    if (!cleanToken) {
      setError("Please enter a valid token identifier.");
      return;
    }

    const engine = new DAGFormulaEngine(template);
    engine.buildGraph();
    if (engine.tokens.has(cleanToken)) {
      setError(`Token "${cleanToken}" is already in use. Please choose a unique token name.`);
      return;
    }

    const next = cloneTemplate(template);
    const sec = (next.sections || []).find((s) => s.id === sectionId);
    if (!sec) return;

    const newRow: TemplateRow = {
      id: `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      token: cleanToken,
      name: cleanName,
      equation: equation.trim() || "0",
      editable,
      sl: (sec.rows || []).length + 1,
    };

    if (!sec.rows) sec.rows = [];
    sec.rows.push(newRow);
    if (sec.subtotal?.equation?.startsWith("=")) {
      sec.subtotal.equation = `= ${sec.rows.map((r) => r.token).join(" + ")}`;
    }

    onAdd(next, newRow);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          <Input
            id="modal-row-name"
            label="Row Name / Label"
            required
            value={name}
            hint={`Text displayed in client PDF document (${sectionTitle}).`}
            onChange={(e) => {
              const val = e.target.value;
              setName(val);
              setError(null);
              if (!tokenTouched) {
                const suggested = sanitizeToken(val, "");
                if (suggested) setToken(suggested);
              }
            }}
            placeholder="e.g. PORT TUG HIRE 1 UNIT MANDATORY PAY"
            autoFocus
          />

          <Input
            id="modal-row-token"
            label="Row Token Variable"
            required
            className={styles.monoUpperInput}
            value={token}
            error={error ?? undefined}
            hint={`Unique token identifier (e.g. ${defaultToken}) used in calculation formulas.`}
            onChange={(e) => {
              setTokenTouched(true);
              setError(null);
              setToken(sanitizeToken(e.target.value, ""));
            }}
          />

          <Select
            id="modal-row-type"
            label="Billing Mode"
            value={editable}
            onChange={(e) => setEditable(e.target.value === "FIXED" ? "FIXED" : "EDITABLE")}
            options={[
              { value: "EDITABLE", label: "Editable (Operator can adjust amount during billing)" },
              { value: "FIXED", label: "Fixed (Standard tariff or calculated by formula)" },
            ]}
          />

          <Input
            id="modal-row-eq"
            label="Amount or Formula"
            className={styles.monoInput}
            value={equation}
            hint="Numeric value (e.g. 1230) or formula (e.g. = PILOT * 1.5)."
            onChange={(e) => setEquation(e.target.value)}
          />
        </Stack>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" id="btn-submit-modal-row">
          Add Row
        </Button>
      </div>
    </form>
  );
}

interface AddChargeModalProps {
  template: InvoiceTemplate;
  sectionId: string;
  onCancel: () => void;
  onAdd: (nextTemplate: InvoiceTemplate, chargeName: string) => void;
}

export function AddChargeModalContent({
  template,
  sectionId,
  onCancel,
  onAdd,
}: AddChargeModalProps) {
  const [name, setName] = useState("");
  const [token, setToken] = useState("");
  const [tokenTouched, setTokenTouched] = useState(false);
  const [equation, setEquation] = useState("0");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanToken = sanitizeToken(token, "");
    if (!cleanName || !cleanToken) return;

    const next = cloneTemplate(template);
    const sec = (next.sections || []).find((s) => s.id === sectionId);
    if (!sec) return;
    if (!sec.charges) sec.charges = [];

    const newCharge: TemplateCharge = {
      id: `c_${Date.now().toString(36)}`,
      token: cleanToken,
      name: cleanName,
      equation: equation.trim() || "0",
      editable: "FIXED",
    };
    sec.charges.push(newCharge);
    onAdd(next, cleanName);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          <Input
            id="modal-charge-name"
            label="Charge Name / Label"
            required
            value={name}
            onChange={(e) => {
              const val = e.target.value;
              setName(val);
              if (!tokenTouched) setToken(sanitizeToken(val, ""));
            }}
            placeholder="e.g. Vat or Source Tax"
            autoFocus
          />

          <Input
            id="modal-charge-token"
            label="Charge Token Variable"
            required
            className={styles.monoUpperInput}
            value={token}
            placeholder="e.g. SEC_VAT"
            onChange={(e) => {
              setTokenTouched(true);
              setToken(sanitizeToken(e.target.value, ""));
            }}
          />

          <Input
            id="modal-charge-eq"
            label="Amount or Formula"
            className={styles.monoInput}
            value={equation}
            onChange={(e) => setEquation(e.target.value)}
          />
        </Stack>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" id="btn-submit-modal-charge">
          Add Charge
        </Button>
      </div>
    </form>
  );
}

interface AddSectionModalProps {
  template: InvoiceTemplate;
  insertBeforeId?: string | null;
  onCancel: () => void;
  onAdd: (nextTemplate: InvoiceTemplate, title: string) => void;
}

export function AddSectionModalContent({
  template,
  insertBeforeId = null,
  onCancel,
  onAdd,
}: AddSectionModalProps) {
  const secCount = (template.sections || []).length + 1;
  const [title, setTitle] = useState(`SECTION ${secCount}`);
  const [color, setColor] = useState("green");
  const [subtotalToken, setSubtotalToken] = useState(`SEC${secCount}_TOTAL`);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanToken = sanitizeToken(subtotalToken, `SEC${secCount}_TOTAL`);
    if (!cleanTitle || !cleanToken) return;

    const next = cloneTemplate(template);
    const newSec: TemplateSection = {
      id: `sec_${Date.now().toString(36)}`,
      title: cleanTitle.toUpperCase(),
      color,
      rows: [
        {
          id: `r_${Date.now().toString(36)}`,
          token: `${cleanToken}_ITEM1`,
          name: "Standard Deliverable",
          equation: "0",
          editable: "EDITABLE",
          sl: 1,
        },
      ],
      charges: [],
      subtotal: {
        token: cleanToken,
        label: "Section Total",
        equation: `= ${cleanToken}_ITEM1`,
      },
    };

    if (!next.sections) next.sections = [];
    if (insertBeforeId) {
      const idx = next.sections.findIndex((s) => s.id === insertBeforeId);
      if (idx !== -1) next.sections.splice(idx, 0, newSec);
      else next.sections.push(newSec);
    } else {
      next.sections.push(newSec);
    }

    if (next.grandTotal?.equation?.includes("SEC")) {
      next.grandTotal.equation = `= ${next.sections.map((s) => s.subtotal.token).join(" + ")}`;
    }

    onAdd(next, cleanTitle);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          <Input
            id="modal-sec-title"
            label="Section Name / Title"
            required
            value={title}
            placeholder="e.g. AS PER PORT TARIFF"
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />

          <Select
            id="modal-sec-color"
            label="Section Color Accent"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            options={[
              { value: "green", label: "Green (Port Tariff)" },
              { value: "blue", label: "Blue (Tariff)" },
              { value: "orange", label: "Orange (Private Service)" },
              { value: "purple", label: "Purple (Standard)" },
            ]}
          />

          <Input
            id="modal-sec-token"
            label="Subtotal Token Variable"
            required
            className={styles.monoUpperInput}
            value={subtotalToken}
            onChange={(e) => setSubtotalToken(sanitizeToken(e.target.value, ""))}
          />
        </Stack>
      </div>

      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" id="btn-submit-modal-sec">
          Add Section
        </Button>
      </div>
    </form>
  );
}


