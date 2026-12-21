"use client";

import React, { useMemo } from "react";
import { Alert } from "@/components/ui";
import { ColumnConfigModal } from "./ColumnConfigModal";
import { DeleteUsageModal } from "./DeleteUsageModal";
import { DocumentTable } from "./DocumentTable";
import { EditorToolbar } from "./EditorToolbar";
import { FormulaBar } from "./FormulaBar";
import { HeaderCellModal } from "./HeaderCellModal";
import { HeaderGridSection } from "./HeaderGridSection";
import {
  addCharge,
  addColumn,
  addConstant,
  addReservedRow,
  addRow,
  addSection,
  deleteReservedRow,
  insertReservedRowIntoSection,
  moveRow,
  reorderColumn,
  reorderSection,
  toggleRowLocked,
  updateCharge,
  updateColumn,
  updateGrandTotal,
  updateRowCell,
  updateSection,
} from "./ops/document-ops";
import { findFormulaUsages } from "./ops/formula-helpers";
import { updateHeaderCell } from "./ops/header-ops";
import { TokenSidebar } from "./TokenSidebar";
import { resolveCapabilities, type InvoiceDocumentEditorProps } from "./types";
import { useInvoiceDocumentState } from "./useInvoiceDocumentState";
import styles from "./InvoiceDocumentEditor.module.css";

export function InvoiceDocumentEditor({
  document,
  onChange,
  values,
  onChangeValues,
  errors: externalErrors,
  capabilities: rawCaps,
}: InvoiceDocumentEditorProps) {
  const caps = useMemo(() => resolveCapabilities(rawCaps), [rawCaps]);
  const state = useInvoiceDocumentState(document, onChange, values, externalErrors, caps);

  const docLevelErrors = state.errorsByLocation.get("document") ?? [];
  const showSidebar = state.sidebarOpen && (caps.formulas || caps.constants || caps.reservedRows);

  return (
    <div className={styles.editorShell}>
      <EditorToolbar
        capabilities={caps}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
        sidebarOpen={showSidebar}
        onUndo={state.handleUndo}
        onRedo={state.handleRedo}
        onAddSection={() => {
          const res = addSection(document, `Section ${document.sections.length + 1}`);
          if (res.error) state.setNotice(res.error);
          else state.commitDoc(res.document);
        }}
        onAddColumn={() => state.setColumnModal({ open: true, column: null })}
        onToggleSidebar={() => state.setSidebarOpen((v) => !v)}
      />

      {state.notice ? <Alert variant="warning" title={state.notice} /> : null}
      {docLevelErrors.map((err, i) => (
        <Alert key={`doc-err-${i}`} variant="danger" title={err.message} />
      ))}

      <FormulaBar
        canEditFormulas={caps.formulas}
        targetLabel={state.targetLabel}
        draft={state.formulaDraft}
        parseError={state.formulaParseError}
        onChangeDraft={state.setFormulaDraft}
        onCommit={state.handleCommitFormula}
        onClearSelection={() => {
          state.setSelectedTarget(null);
          state.setFormulaDraft("");
          state.setFormulaParseError(null);
        }}
      />

      <div className={`${styles.workspace} ${showSidebar ? styles.workspaceWithSidebar : ""}`.trim()}>
        <div className={styles.mainCanvas}>
          <HeaderGridSection
            document={document}
            values={values}
            capabilities={caps}
            errorsByLocation={state.errorsByLocation}
            onChange={state.commitDoc}
            onChangeValues={onChangeValues}
            onEditCell={(cell) => state.setEditingHeaderCell(cell)}
            onNotify={state.setNotice}
          />

          <DocumentTable
            document={document}
            computed={state.computed}
            currency={values?.currency ?? ""}
            capabilities={caps}
            selectedTarget={state.selectedTarget}
            errorsByLocation={state.errorsByLocation}
            onSelectFormulaTarget={state.handleSelectTarget}
            onEditColumn={(col) => state.setColumnModal({ open: true, column: col })}
            onReorderColumn={(colId, toIndex) =>
              state.commitDoc(reorderColumn(document, colId, toIndex))
            }
            onRequestDeleteColumn={(col) =>
              state.setPendingDelete({
                kind: "column",
                columnId: col.id,
                name: col.label,
                usages: findFormulaUsages(document, [col.id]),
              })
            }
            onUpdateSectionTitle={(secId, title) =>
              state.commitDoc(updateSection(document, secId, { title }))
            }
            onMoveSection={(secId, toIndex) =>
              state.commitDoc(reorderSection(document, secId, toIndex))
            }
            onRequestDeleteSection={(secId) => {
              const sec = document.sections.find((s) => s.id === secId);
              if (!sec) return;
              const ids = [
                sec.id,
                sec.baseId,
                ...sec.charges.map((c) => c.id),
                ...sec.rows.map((r) => r.id),
              ];
              state.setPendingDelete({
                kind: "section",
                sectionId: secId,
                name: sec.title || "Section",
                usages: findFormulaUsages(document, ids),
              });
            }}
            onAddRow={(secId, origin) => {
              const res = addRow(document, secId, { origin });
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onAddCharge={(secId) => {
              const sec = document.sections.find((s) => s.id === secId);
              const res = addCharge(
                document,
                secId,
                "Charge",
                sec ? `{{$tok:${sec.baseId}}} * 0.1` : "0",
              );
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onCellChange={(secId, rowId, colId, val) =>
              state.commitDoc(updateRowCell(document, secId, rowId, colId, val))
            }
            onToggleLock={(secId, rowId) =>
              state.commitDoc(toggleRowLocked(document, secId, rowId))
            }
            onMoveRow={(fromSec, rowId, toSec, idx) =>
              state.commitDoc(moveRow(document, fromSec, rowId, toSec, idx))
            }
            onRequestDeleteRow={(secId, rowId) =>
              state.setPendingDelete({
                kind: "row",
                sectionId: secId,
                rowId,
                name: state.labels[rowId] ?? "Row",
                usages: findFormulaUsages(document, [rowId]),
              })
            }
            onUpdateChargeLabel={(secId, chargeId, label) =>
              state.commitDoc(updateCharge(document, secId, chargeId, { label }))
            }
            onRequestDeleteCharge={(secId, chargeId) =>
              state.setPendingDelete({
                kind: "charge",
                sectionId: secId,
                chargeId,
                name: state.labels[chargeId] ?? "Charge",
                usages: findFormulaUsages(document, [chargeId]),
              })
            }
            onUpdateSubtotalLabel={(secId, subtotalLabel) =>
              state.commitDoc(updateSection(document, secId, { subtotalLabel }))
            }
            onUpdateGrandTotalLabel={(label) => state.commitDoc(updateGrandTotal(document, { label }))}
            onDropReservedRow={(reservedId, secId) => {
              const res = insertReservedRowIntoSection(document, reservedId, secId);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
          />
        </div>

        {showSidebar ? (
          <TokenSidebar
            document={document}
            labels={state.labels}
            capabilities={caps}
            hasActiveFormula={state.selectedTarget !== null}
            onInsertTokenName={(name) =>
              state.setFormulaDraft((prev) => `${prev}[${name.replaceAll("]", "]]")}]`)
            }
            onAddConstant={(label, val) => {
              const res = addConstant(document, label, val);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onRequestDeleteConstant={(constantId, name) =>
              state.setPendingDelete({
                kind: "constant",
                constantId,
                name,
                usages: findFormulaUsages(document, [constantId]),
              })
            }
            onAddReservedRow={(label) => {
              const descCol =
                document.columns.find((c) => c.role === "description") ??
                document.columns.find((c) => c.type === "text");
              const res = addReservedRow(document, {
                cells: descCol ? { [descCol.id]: label } : {},
              });
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onInsertReservedRow={(reservedId, secId) => {
              const res = insertReservedRowIntoSection(document, reservedId, secId);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onDeleteReservedRow={(reservedId) =>
              state.commitDoc(deleteReservedRow(document, reservedId))
            }
            onClose={() => state.setSidebarOpen(false)}
          />
        ) : null}
      </div>

      <HeaderCellModal
        open={state.editingHeaderCell !== null}
        cell={state.editingHeaderCell}
        clientFields={values?.clientFields}
        onClose={() => state.setEditingHeaderCell(null)}
        onSave={(label, source) => {
          if (state.editingHeaderCell) {
            state.commitDoc(updateHeaderCell(document, state.editingHeaderCell.id, { label, source }));
          }
          state.setEditingHeaderCell(null);
        }}
      />

      <ColumnConfigModal
        open={state.columnModal.open}
        column={state.columnModal.column}
        labels={state.labels}
        onClose={() => state.setColumnModal({ open: false, column: null })}
        onSave={(patch) => {
          if (state.columnModal.column) {
            state.commitDoc(updateColumn(document, state.columnModal.column.id, patch));
          } else {
            const res = addColumn(document, patch);
            if (res.error) state.setNotice(res.error);
            else state.commitDoc(res.document);
          }
          state.setColumnModal({ open: false, column: null });
        }}
      />

      <DeleteUsageModal
        open={state.pendingDelete !== null}
        itemName={state.pendingDelete?.name ?? ""}
        usages={state.pendingDelete?.usages ?? []}
        onCancel={() => state.setPendingDelete(null)}
        onConfirm={state.handleConfirmDelete}
      />
    </div>
  );
}
