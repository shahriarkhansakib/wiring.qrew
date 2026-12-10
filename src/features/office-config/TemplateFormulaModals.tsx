"use client";

import React, { useState } from "react";
import { Button, Input, Select, Stack } from "@/components/ui";
import { sanitizeToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, OperationalFile } from "@/lib/types";
import { applyOperationalFileToTemplate } from "./header-grid";
import styles from "./StudioModals.module.css";

interface RenameTokenModalProps {
  currentToken: string;
  onCancel: () => void;
  onRename: (nextToken: string) => string | null;
}

export function RenameTokenModalContent({
  currentToken,
  onCancel,
  onRename,
}: RenameTokenModalProps) {
  const [token, setToken] = useState(currentToken);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizeToken(token, "");
    if (!cleaned) {
      setError("Please enter a valid token name.");
      return;
    }
    const err = onRename(cleaned);
    if (err) setError(err);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Input
          id="rename-token-input"
          label="Token Variable Name"
          required
          className={styles.monoUpperInput}
          value={token}
          error={error ?? undefined}
          hint={`Any section subtotal formulas referencing ${currentToken} will update automatically.`}
          onChange={(e) => {
            setError(null);
            setToken(sanitizeToken(e.target.value, ""));
          }}
          autoFocus
        />
      </div>
      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Rename Token</Button>
      </div>
    </form>
  );
}

interface EditFormulaModalProps {
  tokenLabel: string;
  initialEquation: string;
  onCancel: () => void;
  onSave: (equation: string) => string | null;
}

export function EditFormulaModalContent({
  tokenLabel,
  initialEquation,
  onCancel,
  onSave,
}: EditFormulaModalProps) {
  const [equation, setEquation] = useState(initialEquation);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onSave(equation.trim() || "0");
    if (err) setError(err);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Input
          id="inline-formula-modal-input"
          label={`Amount or Formula for ${tokenLabel}`}
          className={styles.monoInput}
          value={equation}
          error={error ?? undefined}
          placeholder="e.g. 1500 or = PILOT * 1.5"
          onChange={(e) => {
            setError(null);
            setEquation(e.target.value);
          }}
          autoFocus
        />
      </div>
      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Apply Formula</Button>
      </div>
    </form>
  );
}

interface AddConstantModalProps {
  scopeLabel: "Global" | "Template";
  defaultValue: string;
  onCancel: () => void;
  onSave: (token: string, value: number) => void;
}

export function AddConstantModalContent({
  scopeLabel,
  defaultValue,
  onCancel,
  onSave,
}: AddConstantModalProps) {
  const [name, setName] = useState("");
  const [valStr, setValStr] = useState(defaultValue);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const token = sanitizeToken(name, "");
    const numeric = Number.parseFloat(valStr);
    if (!token) {
      setError("Please enter a valid constant token name.");
      return;
    }
    if (!Number.isFinite(numeric)) {
      setError("Please enter a numeric constant value.");
      return;
    }
    onSave(token, numeric);
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="modal-body">
        <Stack direction="vertical" gap="4">
          <Input
            id="modal-const-name"
            label={`${scopeLabel} Constant Token Name`}
            required
            className={styles.monoUpperInput}
            value={name}
            placeholder="e.g. PORT_TAX"
            onChange={(e) => {
              setError(null);
              setName(sanitizeToken(e.target.value, ""));
            }}
            autoFocus
          />

          <Input
            id="modal-const-val"
            type="number"
            step="any"
            label="Numeric Value"
            required
            className={styles.monoInput}
            value={valStr}
            error={error ?? undefined}
            onChange={(e) => {
              setError(null);
              setValStr(e.target.value);
            }}
          />
        </Stack>
      </div>
      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Add {scopeLabel} Constant</Button>
      </div>
    </form>
  );
}

interface PrepopulateModalProps {
  template: InvoiceTemplate;
  operationalFiles: OperationalFile[];
  onCancel: () => void;
  onApply: (nextTemplate: InvoiceTemplate, fileTitle: string) => void;
}

export function PrepopulateFileModalContent({
  template,
  operationalFiles,
  onCancel,
  onApply,
}: PrepopulateModalProps) {
  const [selectedId, setSelectedId] = useState(operationalFiles[0]?.id || "");

  const handleApply = () => {
    const file = operationalFiles.find((f) => f.id === selectedId);
    if (!file) return;
    onApply(applyOperationalFileToTemplate(template, file), file.title);
  };

  return (
    <>
      <div className="modal-body">
        <Select
          id="select-prepop-proj"
          label="Choose Operational Project / Product"
          value={selectedId}
          hint="Applying an operational file will update header fields and recalculate dependent tokens live."
          onChange={(e) => setSelectedId(e.target.value)}
          options={operationalFiles.map((f) => ({
            value: f.id,
            label: `${f.fileCode}: ${f.title} (${f.clientName})`,
          }))}
        />
      </div>
      <div className="modal-footer">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          id="btn-confirm-prepop"
          onClick={handleApply}
          disabled={!selectedId}
        >
          Apply to Header Fields
        </Button>
      </div>
    </>
  );
}
