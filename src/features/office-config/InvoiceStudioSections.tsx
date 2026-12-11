"use client";

import React from "react";
import { Button, Input, QrewIcon } from "@/components/ui";
import { formatCurrency, type EvaluatedToken } from "@/lib/dag-formula-engine";
import type { InvoiceTemplate, PremadeDeliverable } from "@/lib/types";
import { cloneTemplate } from "./header-grid";
import { InvoiceStudioChargeRow, InvoiceStudioDeliverableRow } from "./InvoiceStudioRow";
import type { SelectedCell } from "./useInvoiceTemplateStudio";
import styles from "./InvoiceTemplates.module.css";

interface InvoiceStudioSectionsProps {
  template: InvoiceTemplate;
  evaluatedTokens: Map<string, EvaluatedToken>;
  selectedCell: SelectedCell | null;
  draggedRow: { rowId: string; sectionId: string } | null;
  draggedPremade: PremadeDeliverable | null;
  dropTargetRowId: string | null;
  dropTargetSecId: string | null;
  onChangeTemplate: (next: InvoiceTemplate) => void;
  onSelectCell: (next: SelectedCell) => void;
  onOpenAddSectionModal: (insertBeforeId: string | null) => void;
  onOpenAddRowModal: (sectionId: string, sectionTitle: string) => void;
  onOpenAddChargeModal: (sectionId: string, sectionTitle: string) => void;
  onRenameToken: (sectionId: string, rowId: string, currentToken: string) => void;
  onOpenFormulaModal: (target: SelectedCell, tokenLabel: string, currentEquation: string) => void;
  onInsertPremadeItem: (item: PremadeDeliverable, targetSectionId: string) => void;
  onMoveRowAcrossSections: (targetSectionId: string, targetRowId: string) => void;
  onSetDraggedRow: (row: { rowId: string; sectionId: string } | null) => void;
  onSetDraggedPremade: (item: PremadeDeliverable | null) => void;
  onSetDropTargetRowId: (id: string | null) => void;
  onSetDropTargetSecId: (id: string | null) => void;
  onDeleteSectionConfirm: (secId: string, secTitle: string, subtotalToken?: string) => void;
  onNotify: (message: string) => void;
}

const STRIP_CLASSES: Record<string, string> = {
  green: styles.stripGreen,
  blue: styles.stripBlue,
  orange: styles.stripOrange,
  purple: styles.stripPurple,
};

export function InvoiceStudioSections({
  template,
  evaluatedTokens,
  selectedCell,
  draggedRow,
  draggedPremade,
  dropTargetRowId,
  dropTargetSecId,
  onChangeTemplate,
  onSelectCell,
  onOpenAddSectionModal,
  onOpenAddRowModal,
  onOpenAddChargeModal,
  onRenameToken,
  onOpenFormulaModal,
  onInsertPremadeItem,
  onMoveRowAcrossSections,
  onSetDraggedRow,
  onSetDraggedPremade,
  onSetDropTargetRowId,
  onSetDropTargetSecId,
  onDeleteSectionConfirm,
  onNotify,
}: InvoiceStudioSectionsProps) {
  const grandTotalToken = template.grandTotal?.token || "GRAND_TOTAL";
  const grandTotalVal = evaluatedTokens.get(grandTotalToken.toUpperCase())?.value || 0;
  let globalRowIndex = 1;

  return (
    <div className={styles.sheetTableWrap}>
      <table className={styles.sheetTable} id="designer-main-table">
        <thead>
          <tr>
            <th className={styles.colToken} />
            <th className={styles.thSl}>SL</th>
            <th className={styles.thItem}>Item Name / Deliverable (text displayed in PDF)</th>
            <th className={styles.thType}>Type</th>
            <th className={styles.thValue}>{template.currency || "USD"}</th>
            <th className={styles.thActions} />
          </tr>
        </thead>
        <tbody>
          {(template.sections || []).map((sec, secIdx) => {
            const color = sec.color || (secIdx === 0 ? "green" : secIdx === 1 ? "blue" : "orange");
            const subTotalToken = sec.subtotal?.token || `SEC${secIdx + 1}_TOTAL`;
            const subTotalVal = evaluatedTokens.get(subTotalToken.toUpperCase())?.value || 0;
            const isSubtotalSelected =
              selectedCell?.type === "subtotal" && selectedCell.sectionId === sec.id;

            return (
              <React.Fragment key={sec.id}>
                <tr>
                  <td className={styles.colToken} />
                  <td className={styles.dividerCell} colSpan={5}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className={styles.addPillBtn}
                      onClick={() => onOpenAddSectionModal(sec.id)}
                    >
                      + Add section here
                    </Button>
                  </td>
                </tr>

                <tr data-sectionid={sec.id}>
                  <td className={styles.colToken} />
                  <td className={styles.sectionTitleCell} colSpan={5}>
                    <div className={styles.sectionRailBar}>
                      <div className={styles.sectionRailLeft}>
                        <span className={`${styles.sectionStrip} ${STRIP_CLASSES[color] || ""}`.trim()} />
                        <Input
                          size="sm"
                          containerClassName={styles.sectionTitleField}
                          className={styles.sectionTitleInput}
                          value={sec.title}
                          title="Click to rename section"
                          aria-label="Section title"
                          onChange={(e) => {
                            const next = cloneTemplate(template);
                            const found = next.sections.find((s) => s.id === sec.id);
                            if (found) found.title = e.target.value;
                            onChangeTemplate(next);
                          }}
                          onBlur={(e) => {
                            const next = cloneTemplate(template);
                            const found = next.sections.find((s) => s.id === sec.id);
                            if (found) found.title = e.target.value.trim().toUpperCase() || "SECTION";
                            onChangeTemplate(next);
                          }}
                        />
                      </div>
                      <div className={styles.sectionRailActions}>
                        {template.sections.length > 1 ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            iconOnly
                            className={styles.deleteSectionBtn}
                            title="Delete Section"
                            aria-label={`Delete ${sec.title}`}
                            onClick={() =>
                              onDeleteSectionConfirm(sec.id, sec.title, sec.subtotal?.token)
                            }
                          >
                            <QrewIcon name="trash" size={14} />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </td>
                </tr>

                {(sec.rows || []).map((row) => {
                  const val = evaluatedTokens.get(row.token.toUpperCase())?.value || 0;
                  const sl = row.sl || globalRowIndex++;
                  return (
                    <InvoiceStudioDeliverableRow
                      key={row.id}
                      template={template}
                      sectionId={sec.id}
                      row={row}
                      sl={sl}
                      val={val}
                      isSelected={selectedCell?.type === "row" && selectedCell.rowId === row.id}
                      isBeingDragged={draggedRow?.rowId === row.id}
                      isDropTarget={dropTargetRowId === row.id}
                      draggedPremade={draggedPremade}
                      onChangeTemplate={onChangeTemplate}
                      onSelectCell={onSelectCell}
                      onRenameToken={onRenameToken}
                      onOpenFormulaModal={onOpenFormulaModal}
                      onInsertPremadeItem={onInsertPremadeItem}
                      onMoveRowAcrossSections={onMoveRowAcrossSections}
                      onSetDraggedRow={onSetDraggedRow}
                      onSetDraggedPremade={onSetDraggedPremade}
                      onSetDropTargetRowId={onSetDropTargetRowId}
                      onNotify={onNotify}
                    />
                  );
                })}

                {(sec.charges || []).map((charge) => (
                  <InvoiceStudioChargeRow
                    key={charge.id}
                    template={template}
                    sectionId={sec.id}
                    charge={charge}
                    val={evaluatedTokens.get(charge.token.toUpperCase())?.value || 0}
                    isSelected={selectedCell?.type === "charge" && selectedCell.chargeId === charge.id}
                    onChangeTemplate={onChangeTemplate}
                    onSelectCell={onSelectCell}
                    onOpenFormulaModal={onOpenFormulaModal}
                  />
                ))}

                <tr
                  className={dropTargetSecId === sec.id ? styles.dropTargetActive : undefined}
                  onDragOver={(e) => {
                    if (!draggedPremade) return;
                    e.preventDefault();
                    if (dropTargetSecId !== sec.id) onSetDropTargetSecId(sec.id);
                  }}
                  onDragLeave={() => {
                    if (dropTargetSecId === sec.id) onSetDropTargetSecId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    onSetDropTargetSecId(null);
                    if (draggedPremade) {
                      onInsertPremadeItem(draggedPremade, sec.id);
                      onSetDraggedPremade(null);
                    }
                  }}
                >
                  <td className={styles.colToken} />
                  <td className={styles.addRowCell} colSpan={2}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className={styles.addPillBtn}
                      onClick={() => onOpenAddRowModal(sec.id, sec.title)}
                    >
                      + Add row
                    </Button>
                  </td>
                  <td className={styles.addChargeCell} colSpan={3}>
                    <Button
                      size="sm"
                      variant="ghost"
                      className={styles.addPillBtn}
                      onClick={() => onOpenAddChargeModal(sec.id, sec.title)}
                    >
                      + Add section charge
                    </Button>
                  </td>
                </tr>

                <tr className={`${styles.subtotalRow} ${isSubtotalSelected ? styles.rowSelected : ""}`.trim()}>
                  <td className={styles.colToken}>
                    <span className={styles.tokenBadgeStatic}>{subTotalToken}</span>
                  </td>
                  <td className={styles.subtotalLabelCell} colSpan={3}>
                    Section Total
                  </td>
                  <td
                    className={`${styles.subtotalValueCell} ${isSubtotalSelected ? styles.cellSelected : ""}`.trim()}
                    onClick={() => onSelectCell({ type: "subtotal", sectionId: sec.id })}
                    onDoubleClick={() =>
                      onOpenFormulaModal(
                        { type: "subtotal", sectionId: sec.id },
                        subTotalToken,
                        sec.subtotal?.equation || "0"
                      )
                    }
                  >
                    {formatCurrency(subTotalVal)}
                  </td>
                  <td className={styles.cellActions} />
                </tr>
              </React.Fragment>
            );
          })}

          <tr>
            <td className={styles.colToken} />
            <td className={styles.dividerCell} colSpan={5}>
              <Button
                size="sm"
                variant="ghost"
                id="btn-add-section-bottom"
                className={styles.addPillBtn}
                onClick={() => onOpenAddSectionModal(null)}
              >
                + Add section here
              </Button>
            </td>
          </tr>

          <tr
            className={`${styles.grandtotalRow} ${
              selectedCell?.type === "grandTotal" ? styles.rowSelected : ""
            }`.trim()}
          >
            <td className={styles.colToken}>
              <span className={styles.tokenBadgeStatic}>{grandTotalToken}</span>
            </td>
            <td className={styles.cellSl} />
            <td className={styles.subtotalLabelCell}>TOTAL</td>
            <td className={styles.cellType} />
            <td
              className={`${styles.grandtotalValueCell} ${
                selectedCell?.type === "grandTotal" ? styles.cellSelected : ""
              }`.trim()}
              onClick={() => onSelectCell({ type: "grandTotal" })}
              onDoubleClick={() =>
                onOpenFormulaModal(
                  { type: "grandTotal" },
                  grandTotalToken,
                  template.grandTotal?.equation || "0"
                )
              }
            >
              {formatCurrency(grandTotalVal)}
            </td>
            <td className={styles.cellActions} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}
