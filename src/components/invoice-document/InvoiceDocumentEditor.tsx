"use client";

import React, { useMemo, useRef } from "react";
import { Alert } from "@/components/ui";
import { ColumnConfigModal } from "./ColumnConfigModal";
import { DeleteUsageModal } from "./DeleteUsageModal";
import { DocumentTable } from "./DocumentTable";
import { EditorToolbar } from "./EditorToolbar";
import { FormulaBar, type FormulaBarHandle } from "./FormulaBar";
import { HeaderCellModal } from "./HeaderCellModal";
import { HeaderGridSection } from "./HeaderGridSection";
import {
  addCharge,
  addColumn,
  addConstant,
  addReservedRow,
  addRow,
  addSection,
  insertReservedRowIntoSection,
  moveRow,
  reorderColumn,
  reorderSection,
  toggleRowLocked,
  updateCharge,
  updateColumn,
  updateConstant,
  updateGrandTotal,
  updateReservedRow,
  updateRowCell,
  updateSection,
} from "./ops/document-ops";
import { formatTokenReference } from "./ops/formula-editing";
import { findFormulaUsages } from "./ops/formula-helpers";
import { deleteHeaderCol, deleteHeaderRow, updateHeaderCell } from "./ops/header-ops";
import { isPermanentDelete } from "./ops/row-permissions";
import { ReservedRowModal } from "./ReservedRowModal";
import { TokenSidebar } from "./TokenSidebar";
import { resolveCapabilities, type InvoiceDocumentEditorProps } from "./types";
import { useInvoiceDocumentState } from "./useInvoiceDocumentState";
import styles from "./InvoiceDocumentEditor.module.css";

export function InvoiceDocumentEditor({
  document,
  onChange,
  documentKey,
  values,
  onChangeValues,
  errors: externalErrors,
  capabilities: rawCaps,
  history,
}: InvoiceDocumentEditorProps) {
  const caps = useMemo(() => resolveCapabilities(rawCaps), [rawCaps]);
  const formulaBarRef = useRef<FormulaBarHandle>(null);
  const state = useInvoiceDocumentState(
    document,
    onChange,
    values,
    externalErrors,
    caps,
    documentKey,
    history,
  );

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

      <div className={styles.formulaBarSticky}>
        <FormulaBar
          ref={formulaBarRef}
          canEditFormulas={caps.formulas}
          targetKey={state.targetKey}
          targetLabel={state.targetLabel}
          draft={state.formulaDraft}
          parseError={state.formulaParseError}
          tokens={state.tokenPool.allTokens}
          cyclicReasons={state.cyclicReasons}
          onChangeDraft={state.setFormulaDraft}
          onCommit={state.handleCommitFormula}
          onClearSelection={() => {
            state.setSelectedTarget(null);
            state.setFormulaDraft("");
            state.setFormulaParseError(null);
          }}
        />
      </div>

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
            onRequestDeleteHeaderRow={(rowIndex) => {
              const guard = deleteHeaderRow(document, rowIndex);
              if (guard.error) {
                state.setNotice(guard.error);
                return;
              }
              const removedIds = document.header.cells
                .filter((c) => c.row === rowIndex && c.rowspan === 1)
                .map((c) => c.id);
              state.requestDelete({
                kind: "headerRow",
                rowIndex,
                name: `Header row ${rowIndex + 1}`,
                usages: findFormulaUsages(document, removedIds),
              });
            }}
            onRequestDeleteHeaderCol={(colIndex) => {
              const guard = deleteHeaderCol(document, colIndex);
              if (guard.error) {
                state.setNotice(guard.error);
                return;
              }
              const removedIds = document.header.cells
                .filter((c) => c.col === colIndex && c.colspan === 1)
                .map((c) => c.id);
              state.requestDelete({
                kind: "headerCol",
                colIndex,
                name: `Header column ${colIndex + 1}`,
                usages: findFormulaUsages(document, removedIds),
              });
            }}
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
            onResizeColumn={(colId, width) =>
              state.commitDoc(updateColumn(document, colId, { width }), `width:${colId}`)
            }
            onReorderColumn={(colId, toIndex) =>
              state.commitDoc(reorderColumn(document, colId, toIndex))
            }
            onRequestDeleteColumn={(col) =>
              state.requestDelete({
                kind: "column",
                columnId: col.id,
                name: col.label,
                usages: findFormulaUsages(document, [col.id]),
              })
            }
            onUpdateSectionTitle={(secId, title) =>
              state.commitDoc(updateSection(document, secId, { title }), `title:${secId}`)
            }
            onMoveSection={(secId, toIndex) =>
              state.commitDoc(reorderSection(document, secId, toIndex))
            }
            onRequestDeleteSection={(secId) => {
              const secIdx = document.sections.findIndex((s) => s.id === secId);
              const sec = secIdx >= 0 ? document.sections[secIdx] : undefined;
              if (!sec) return;
              const ids = [
                sec.id,
                sec.baseId,
                ...sec.charges.map((c) => c.id),
                ...sec.rows.map((r) => r.id),
              ];
              state.requestDelete({
                kind: "section",
                sectionId: secId,
                name: sec.title.trim() || `Section ${secIdx + 1}`,
                usages: findFormulaUsages(document, ids),
              });
            }}
            onAddRow={(secId, origin) => {
              const res = addRow(document, secId, { origin });
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onInsertReservedRow={(reservedId, secId) => {
              const res = insertReservedRowIntoSection(document, reservedId, secId);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onAddCharge={(secId) => {
              const res = addCharge(document, secId, "Additional charge", "0");
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onCellChange={(secId, rowId, colId, val) =>
              state.commitDoc(
                updateRowCell(document, secId, rowId, colId, val),
                `cell:${rowId}:${colId}`,
              )
            }
            onToggleLock={(secId, rowId) =>
              state.commitDoc(toggleRowLocked(document, secId, rowId))
            }
            onMoveRow={(fromSec, rowId, toSec, idx) =>
              state.commitDoc(moveRow(document, fromSec, rowId, toSec, idx))
            }
            onRequestDeleteRow={(secId, rowId) =>
              state.requestDelete({
                kind: "row",
                sectionId: secId,
                rowId,
                name: state.labels[rowId] ?? "Row",
                usages: findFormulaUsages(document, [rowId]),
                permanent: isPermanentDelete(document, rowId, caps, history),
              })
            }
            onUpdateChargeLabel={(secId, chargeId, label) =>
              state.commitDoc(
                updateCharge(document, secId, chargeId, { label }),
                `charge:${chargeId}`,
              )
            }
            onRequestDeleteCharge={(secId, chargeId) =>
              state.requestDelete({
                kind: "charge",
                sectionId: secId,
                chargeId,
                name: state.labels[chargeId] ?? "Charge",
                usages: findFormulaUsages(document, [chargeId]),
              })
            }
            onUpdateSubtotalLabel={(secId, subtotalLabel) =>
              state.commitDoc(
                updateSection(document, secId, { subtotalLabel }),
                `subtotal:${secId}`,
              )
            }
            onUpdateGrandTotalLabel={(label) =>
              state.commitDoc(updateGrandTotal(document, { label }), "grandTotal")
            }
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
            tokenPool={state.tokenPool}
            cyclicReasons={state.cyclicReasons}
            capabilities={caps}
            hasActiveFormula={state.selectedTarget !== null}
            onInsertTokenName={(name) => {
              if (formulaBarRef.current) {
                formulaBarRef.current.insertToken(name);
              } else {
                state.setFormulaDraft((prev) => `${prev}${formatTokenReference(name)}`);
              }
            }}
            onAddConstant={(label, val) => {
              const res = addConstant(document, label, val);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onUpdateConstant={(constantId, patch) =>
              state.commitDoc(updateConstant(document, constantId, patch))
            }
            onRequestDeleteConstant={(constantId, name) =>
              state.requestDelete({
                kind: "constant",
                constantId,
                name,
                usages: findFormulaUsages(document, [constantId]),
              })
            }
            onOpenNewReservedRow={() => state.setReservedModal({ open: true, row: null })}
            onEditReservedRow={(row) => state.setReservedModal({ open: true, row })}
            onInsertReservedRow={(reservedId, secId) => {
              const res = insertReservedRowIntoSection(document, reservedId, secId);
              if (res.error) state.setNotice(res.error);
              else state.commitDoc(res.document);
            }}
            onRequestDeleteReservedRow={(rowId, name) =>
              state.requestDelete({
                kind: "reservedRow",
                rowId,
                name,
                usages: [],
              })
            }
            onClose={() => state.setSidebarOpen(false)}
          />
        ) : null}
      </div>

      <HeaderCellModal
        open={state.editingHeaderCell !== null}
        cell={state.editingHeaderCell}
        clientFields={values?.clientFields}
        fileFields={values?.kind === "file" ? (values.fileFields ?? []) : undefined}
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

      <ReservedRowModal
        open={state.reservedModal.open}
        row={state.reservedModal.row}
        columns={document.columns}
        labels={state.labels}
        canEditFormulas={caps.formulas}
        onClose={() => state.setReservedModal({ open: false, row: null })}
        onSave={(draft) => {
          if (state.reservedModal.row) {
            state.commitDoc(updateReservedRow(document, state.reservedModal.row.id, draft));
          } else {
            const res = addReservedRow(document, draft);
            if (res.error) state.setNotice(res.error);
            else state.commitDoc(res.document);
          }
          state.setReservedModal({ open: false, row: null });
        }}
      />

      <DeleteUsageModal
        open={state.pendingDelete !== null}
        itemName={state.pendingDelete?.name ?? ""}
        usages={state.pendingDelete?.usages ?? []}
        canSkipConfirm={Boolean(documentKey)}
        countsAsZero={
          state.pendingDelete?.kind === "row" &&
          Object.hasOwn(values?.templateRows ?? {}, state.pendingDelete.rowId)
        }
        permanent={state.pendingDelete?.kind === "row" && state.pendingDelete.permanent}
        onCancel={() => state.setPendingDelete(null)}
        onConfirm={state.handleConfirmDelete}
      />
    </div>
  );
}
