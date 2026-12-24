"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { computeDocument, validateDocument, type Column, type DocumentError, type Row, type TokenId } from "@/lib/formula";
import { engineDocumentFor } from "@/lib/invoice-file-values";
import type { HeaderCell, InvoiceDocument } from "@/lib/invoice-file-values";
import { setSkipDeleteConfirm, shouldSkipDeleteConfirm } from "./ops/delete-prefs";
import {
  deleteCharge,
  deleteColumn,
  deleteConstant,
  deleteReservedRow,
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
import { buildTokenPool, getCyclicTokenReasons, getTargetTokenId } from "./ops/formula-tokens";
import { deleteHeaderCol, deleteHeaderRow } from "./ops/header-ops";
import {
  canRedo,
  canUndo,
  createHistory,
  DEFAULT_HISTORY_LIMIT,
  pushHistory,
  redoHistory,
  syncExternalHistory,
  undoHistory,
} from "./ops/history";
import { completeDocumentNumbers, completeHeaderNumbers } from "./ops/numeric-input";
import type {
  EditHistoryControls,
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
  | { kind: "constant"; constantId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "reservedRow"; rowId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "headerRow"; rowIndex: number; name: string; usages: FormulaUsage[] }
  | { kind: "headerCol"; colIndex: number; name: string; usages: FormulaUsage[] };

export function useInvoiceDocumentState(
  document: InvoiceDocument,
  onChange: (next: InvoiceDocument, group?: string) => void,
  values: InvoiceDocumentValues | undefined,
  externalErrors: readonly DocumentError[] | undefined,
  caps: InvoiceDocumentCapabilities,
  documentKey?: string,
  external?: EditHistoryControls,
) {
  const [history, setHistory] = useState(() => createHistory(document));

  if (!Object.is(history.present, document)) {
    setHistory((prev) => syncExternalHistory(prev, document));
  }

  const commitDoc = useCallback(
    (next: InvoiceDocument, group?: string) => {
      if (Object.is(next, document)) return;
      setHistory((prev) => pushHistory(prev, next, DEFAULT_HISTORY_LIMIT, group));
      onChange(next, group);
    },
    [document, onChange],
  );

  const handleUndo = useCallback(() => {
    if (external) {
      external.undo();
      return;
    }
    if (!canUndo(history)) return;
    const next = undoHistory(history);
    setHistory(next);
    onChange(next.present);
  }, [external, history, onChange]);

  const handleRedo = useCallback(() => {
    if (external) {
      external.redo();
      return;
    }
    if (!canRedo(history)) return;
    const next = redoHistory(history);
    setHistory(next);
    onChange(next.present);
  }, [external, history, onChange]);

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
  const [reservedModal, setReservedModal] = useState<{ open: boolean; row: Row | null }>({
    open: false,
    row: null,
  });
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);

  const expenseCategories = values?.expenseCategories;
  const labels = useMemo(
    () => buildTokenLabels(document, expenseCategories),
    [document, expenseCategories],
  );

  const { computed, engineErrors } = useMemo(() => {
    const minorDigits = values?.minorDigits ?? 2;
    const kind = values?.kind ?? "general";
    const headerValues =
      values?.headerValues && completeHeaderNumbers(document, values.headerValues);
    const engineDocument = engineDocumentFor(completeDocumentNumbers(document), headerValues);
    const validationErrors = validateDocument(engineDocument, { kind });
    const computeRes = computeDocument(engineDocument, {
      headerValues,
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

  const executeDelete = useCallback(
    (target: PendingDelete) => {
      switch (target.kind) {
        case "column": {
          const res = deleteColumn(document, target.columnId);
          if (res.error) setNotice(res.error);
          else commitDoc(res.document);
          break;
        }
        case "section":
          commitDoc(deleteSection(document, target.sectionId));
          break;
        case "row":
          commitDoc(deleteRow(document, target.sectionId, target.rowId));
          break;
        case "charge":
          commitDoc(deleteCharge(document, target.sectionId, target.chargeId));
          break;
        case "constant":
          commitDoc(deleteConstant(document, target.constantId));
          break;
        case "reservedRow":
          commitDoc(deleteReservedRow(document, target.rowId));
          break;
        case "headerRow": {
          const res = deleteHeaderRow(document, target.rowIndex);
          if (res.error) setNotice(res.error);
          else commitDoc(res.document);
          break;
        }
        case "headerCol": {
          const res = deleteHeaderCol(document, target.colIndex);
          if (res.error) setNotice(res.error);
          else commitDoc(res.document);
          break;
        }
      }
    },
    [document, commitDoc],
  );

  const requestDelete = useCallback(
    (target: PendingDelete) => {
      if (target.usages.length === 0 && shouldSkipDeleteConfirm(documentKey)) {
        executeDelete(target);
        return;
      }
      setPendingDelete(target);
    },
    [documentKey, executeDelete],
  );

  const handleConfirmDelete = useCallback(
    (dontAskAgain: boolean) => {
      if (!pendingDelete) return;
      if (dontAskAgain && documentKey && pendingDelete.usages.length === 0) {
        setSkipDeleteConfirm(documentKey, true);
      }
      executeDelete(pendingDelete);
      setPendingDelete(null);
    },
    [pendingDelete, documentKey, executeDelete],
  );

  const targetLabel = selectedTarget ? getTargetLabel(document, selectedTarget, labels) : null;
  const targetKey = selectedTarget
    ? `${selectedTarget.kind}:${getTargetTokenId(document, selectedTarget)}`
    : null;
  const tokenPool = useMemo(
    () => buildTokenPool(document, labels, computed, values, selectedTarget),
    [document, labels, computed, values, selectedTarget],
  );
  const cyclicReasons = useMemo(
    () => getCyclicTokenReasons(document, selectedTarget, labels),
    [document, selectedTarget, labels],
  );

  return {
    canUndo: external ? external.canUndo : canUndo(history),
    canRedo: external ? external.canRedo : canRedo(history),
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
    reservedModal,
    setReservedModal,
    pendingDelete,
    setPendingDelete,
    labels,
    computed,
    errorsByLocation,
    targetKey,
    targetLabel,
    tokenPool,
    cyclicReasons,
    handleSelectTarget,
    handleCommitFormula,
    requestDelete,
    handleConfirmDelete,
  };
}
