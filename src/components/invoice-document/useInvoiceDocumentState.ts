"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computeDocument,
  validateDocument,
  type Column,
  type DocumentError,
  type HeaderCell,
  type InvoiceDocument,
  type TokenId,
} from "@/lib/formula";
import {
  deleteCharge,
  deleteColumn,
  deleteConstant,
  deleteRow,
  deleteSection,
} from "./ops/document-ops";
import {
  buildTokenLabels,
  commitDisplayFormula,
  displayFormula,
  formatDocumentError,
  getTargetFormula,
  getTargetLabel,
  indexErrorsByLocation,
  setTargetFormula,
} from "./ops/formula-helpers";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  syncExternalHistory,
  undoHistory,
} from "./ops/history";
import type {
  FormulaTarget,
  FormulaUsage,
  InvoiceDocumentCapabilities,
  InvoiceDocumentValues,
} from "./types";

export type PendingDelete =
  | { kind: "column"; columnId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "section"; sectionId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "row"; sectionId: TokenId; rowId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "charge"; sectionId: TokenId; chargeId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "constant"; constantId: TokenId; name: string; usages: FormulaUsage[] };

export function useInvoiceDocumentState(
  document: InvoiceDocument,
  onChange: (next: InvoiceDocument) => void,
  values: InvoiceDocumentValues | undefined,
  externalErrors: readonly DocumentError[] | undefined,
  caps: InvoiceDocumentCapabilities,
) {
  const [history, setHistory] = useState(() => createHistory(document));

  if (!Object.is(history.present, document)) {
    setHistory((prev) => syncExternalHistory(prev, document));
  }

  const commitDoc = useCallback(
    (next: InvoiceDocument) => {
      if (Object.is(next, document)) return;
      setHistory((prev) => pushHistory(prev, next));
      onChange(next);
    },
    [document, onChange],
  );

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (!canUndo(prev)) return prev;
      const next = undoHistory(prev);
      onChange(next.present);
      return next;
    });
  }, [onChange]);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (!canRedo(prev)) return prev;
      const next = redoHistory(prev);
      onChange(next.present);
      return next;
    });
  }, [onChange]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const [sidebarOpen, setSidebarOpen] = useState(
    caps.formulas || caps.constants || caps.reservedRows,
  );
  const [selectedTarget, setSelectedTarget] = useState<FormulaTarget | null>(null);
  const [formulaDraft, setFormulaDraft] = useState("");
  const [formulaParseError, setFormulaParseError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingHeaderCell, setEditingHeaderCell] = useState<HeaderCell | null>(null);
  const [columnModal, setColumnModal] = useState<{ open: boolean; column: Column | null }>({
    open: false,
    column: null,
  });
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  const labels = useMemo(() => buildTokenLabels(document), [document]);

  const { computed, engineErrors } = useMemo(() => {
    const minorDigits = values?.minorDigits ?? 2;
    const kind = values?.kind ?? "general";
    const validationErrors = validateDocument(document, { kind });
    const computeRes = computeDocument(document, {
      headerValues: values?.headerValues,
      invoiceFields: values?.invoiceFields,
      minorDigits,
      resolveExpenseCategory: values?.resolveExpenseCategory,
    });
    const combined: DocumentError[] = [...validationErrors];
    if (!computeRes.ok) combined.push(computeRes.error);
    return {
      computed: computeRes.ok ? computeRes.value : null,
      engineErrors: combined,
    };
  }, [document, values]);

  const allErrors = useMemo(
    () =>
      [...engineErrors, ...(externalErrors ?? [])].map((err) => ({
        ...err,
        message: formatDocumentError(err, labels),
      })),
    [engineErrors, externalErrors, labels],
  );

  const errorsByLocation = useMemo(() => indexErrorsByLocation(allErrors), [allErrors]);

  const handleSelectTarget = useCallback(
    (target: FormulaTarget) => {
      setSelectedTarget(target);
      setFormulaParseError(null);
      const raw = getTargetFormula(document, target);
      const res = displayFormula(raw, labels);
      if (res.ok) {
        setFormulaDraft(res.value);
      } else {
        setFormulaDraft(raw ?? "");
        setFormulaParseError(res.error.message);
      }
    },
    [document, labels],
  );

  const handleCommitFormula = useCallback(() => {
    if (!selectedTarget) return;
    const res = commitDisplayFormula(formulaDraft, labels);
    if (!res.ok) {
      setFormulaParseError(res.error.message);
      return;
    }
    setFormulaParseError(null);
    commitDoc(setTargetFormula(document, selectedTarget, res.value));
  }, [selectedTarget, formulaDraft, labels, commitDoc, document]);

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDelete) return;
    switch (pendingDelete.kind) {
      case "column": {
        const res = deleteColumn(document, pendingDelete.columnId);
        if (res.error) setNotice(res.error);
        else commitDoc(res.document);
        break;
      }
      case "section":
        commitDoc(deleteSection(document, pendingDelete.sectionId));
        break;
      case "row":
        commitDoc(deleteRow(document, pendingDelete.sectionId, pendingDelete.rowId));
        break;
      case "charge":
        commitDoc(deleteCharge(document, pendingDelete.sectionId, pendingDelete.chargeId));
        break;
      case "constant":
        commitDoc(deleteConstant(document, pendingDelete.constantId));
        break;
    }
    setPendingDelete(null);
  }, [pendingDelete, document, commitDoc]);

  const targetLabel = selectedTarget ? getTargetLabel(document, selectedTarget, labels) : null;

  return {
    canUndo: canUndo(history),
    canRedo: canRedo(history),
    commitDoc,
    handleUndo,
    handleRedo,
    sidebarOpen,
    setSidebarOpen,
    selectedTarget,
    setSelectedTarget,
    formulaDraft,
    setFormulaDraft,
    formulaParseError,
    setFormulaParseError,
    notice,
    setNotice,
    editingHeaderCell,
    setEditingHeaderCell,
    columnModal,
    setColumnModal,
    pendingDelete,
    setPendingDelete,
    labels,
    computed,
    errorsByLocation,
    targetLabel,
    handleSelectTarget,
    handleCommitFormula,
    handleConfirmDelete,
  };
}
