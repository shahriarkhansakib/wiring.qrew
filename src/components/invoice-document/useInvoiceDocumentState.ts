"use client";

import { useCallback, useMemo, useState } from "react";
import type { Column, DocumentError, Row, TokenId } from "@/lib/formula";
import type { HeaderCell, InvoiceDocument } from "@/lib/invoice-file-values";
import { setSkipDeleteConfirm, shouldSkipDeleteConfirm } from "./ops/delete-prefs";
import {
  deleteCharge,
  deleteColumn,
  deleteConstant,
  deleteReservedRow,
  deleteRow,
  deleteSection,
  withoutRow,
} from "./ops/document-ops";
import {
  commitDisplayFormula,
  displayFormula,
  getTargetFormula,
  getTargetLabel,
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
import type {
  EditHistoryControls,
  FormulaTarget,
  FormulaUsage,
  InvoiceDocumentCapabilities,
  InvoiceDocumentValues,
} from "./types";
import { useComputedDocument } from "./useComputedDocument";
import { useUndoKeys } from "./useUndoKeys";

export type PendingDelete =
  | { kind: "column"; columnId: TokenId; name: string; usages: FormulaUsage[] }
  | { kind: "section"; sectionId: TokenId; name: string; usages: FormulaUsage[] }
  | {
      kind: "row";
      sectionId: TokenId;
      rowId: TokenId;
      name: string;
      usages: FormulaUsage[];
      /** Undo cannot bring it back. */
      permanent: boolean;
    }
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

  useUndoKeys(handleUndo, handleRedo);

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

  const { labels, computed, errorsByLocation } = useComputedDocument(
    document,
    values,
    externalErrors,
  );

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
          if (target.permanent && external?.rewriteDocument) {
            external.rewriteDocument((doc) => withoutRow(doc, target.rowId));
          } else {
            commitDoc(deleteRow(document, target.sectionId, target.rowId));
          }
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
    [document, commitDoc, external],
  );

  const requestDelete = useCallback(
    (target: PendingDelete) => {
      const permanent = target.kind === "row" && target.permanent;
      if (!permanent && target.usages.length === 0 && shouldSkipDeleteConfirm(documentKey)) {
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
