"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatGroupedDecimal } from "@/components/invoice-paper";
import { Alert, Button } from "@/components/ui";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import { formatMoney } from "@/lib/money";
import { DeleteUsageModal } from "../DeleteUsageModal";
import {
  addRow,
  deleteRow,
  insertReservedRowIntoSection,
  updateRowCell,
  withoutRow,
} from "../ops/document-ops";
import { findFormulaUsages } from "../ops/formula-helpers";
import { isPermanentDelete } from "../ops/row-permissions";
import { resolveCapabilities, type InvoiceDocumentEditorProps } from "../types";
import { useComputedDocument } from "../useComputedDocument";
import { useUndoKeys } from "../useUndoKeys";
import { FillHeader } from "./FillHeader";
import { FillSection } from "./FillSection";
import { formulaErrors } from "./formula-errors";
import styles from "./InvoiceDocumentFill.module.css";
import { fillBoxes, moveToNextEmpty, nextEmptyBox } from "./next-empty-box";
import { ReservedLinesPanel } from "./ReservedLinesPanel";

type InvoiceDocumentFillProps = Omit<InvoiceDocumentEditorProps, "documentKey" | "history"> &
  Required<Pick<InvoiceDocumentEditorProps, "history">>;

/**
 * Fills in an invoice without its formulas: boxes for what a person types, text for what is
 * calculated. It takes what `InvoiceDocumentEditor` takes, so a screen can switch between them.
 */
export function InvoiceDocumentFill({
  document,
  onChange,
  values,
  onChangeValues,
  errors: externalErrors,
  capabilities,
  history,
}: InvoiceDocumentFillProps) {
  const caps = useMemo(() => resolveCapabilities(capabilities), [capabilities]);
  const { computed, errorsByLocation } = useComputedDocument(document, values, externalErrors);
  const problems = formulaErrors(errorsByLocation);
  const root = useRef<HTMLDivElement>(null);
  /** Where the cursor goes once the change is on the screen: a line's first box, or a section. */
  const focusAfter = useRef<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [chosenSection, setChosenSection] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    readonly sectionId: string;
    readonly rowId: string;
    readonly name: string;
  } | null>(null);
  useUndoKeys(history.undo, history.redo);

  const titles = document.sections.map((section, index) => ({
    value: section.id,
    label: section.title.trim() || `Section ${index + 1}`,
  }));
  const targetSection =
    document.sections.find((s) => s.id === chosenSection)?.id ?? document.sections[0]?.id ?? "";

  useEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    focusAfter.current = null;
    const place = root.current?.querySelector<HTMLElement>(target);
    if (!place) return;
    const box = nextEmptyBox(fillBoxes(place), null);
    if (box) box.focus();
    else if (place.matches("section")) place.focus({ preventScroll: true });
    place.scrollIntoView({ block: "nearest" });
  }, [document]);

  const add = (
    sectionId: string,
    result: { readonly document: InvoiceDocument; readonly rowId?: string; readonly error?: string },
  ) => {
    setNotice(result.error ?? null);
    if (result.error || !result.rowId) return;
    focusAfter.current = `[data-location="row:${sectionId}:${result.rowId}"]`;
    onChange(result.document);
  };

  const isPermanent = (rowId: string) => isPermanentDelete(document, rowId, caps, history);

  const remove = (sectionId: string, rowId: string) => {
    focusAfter.current = `[data-fill-section="${sectionId}"]`;
    if (isPermanent(rowId)) history.rewriteDocument?.((doc) => withoutRow(doc, rowId));
    else onChange(deleteRow(document, sectionId, rowId));
  };

  const askOrRemove = (sectionId: string, rowId: string, name: string) => {
    // A template line that a formula names counts as 0 once removed; any other would break it.
    const breaks =
      !Object.hasOwn(values?.templateRows ?? {}, rowId) &&
      findFormulaUsages(document, [rowId]).length > 0;
    if (breaks || isPermanent(rowId)) setPendingDelete({ sectionId, rowId, name });
    else remove(sectionId, rowId);
  };

  const headerValues = values?.headerValues ?? {};
  const showReserved =
    caps.reservedRows && document.reservedRows.length > 0 && document.sections.length > 0;

  return (
    <div ref={root} className={styles.fill} onKeyDown={moveToNextEmpty}>
      {notice ? <Alert variant="warning" title={notice} /> : null}
      {problems.length > 0 ? (
        <Alert
          variant="danger"
          title="The total cannot be calculated"
          description={`${problems.join(" ")} This is fixed in Edit, by someone who may change formulas.`}
        />
      ) : null}

      {caps.values && onChangeValues ? (
        <FillHeader
          document={document}
          headerValues={headerValues}
          onChange={(cellId, value) =>
            onChangeValues({ ...values, headerValues: { ...headerValues, [cellId]: value } })
          }
        />
      ) : null}

      <div className={showReserved ? styles.withPanel : styles.lines}>
        <div className={styles.lines}>
          {document.sections.map((section, index) => (
            <FillSection
              key={section.id}
              section={section}
              title={titles[index]?.label ?? ""}
              columns={document.columns}
              linesBefore={document.sections.slice(0, index).reduce((n, s) => n + s.rows.length, 0)}
              computed={computed}
              capabilities={caps}
              errorsByLocation={errorsByLocation}
              onCellChange={(rowId, columnId, value) =>
                onChange(
                  updateRowCell(document, section.id, rowId, columnId, value),
                  `cell:${rowId}:${columnId}`,
                )
              }
              onAddRow={() => add(section.id, addRow(document, section.id, { origin: "custom" }))}
              onDeleteRow={(rowId, name) => askOrRemove(section.id, rowId, name)}
              onFocus={() => setChosenSection(section.id)}
            />
          ))}
        </div>
        {showReserved ? (
          <ReservedLinesPanel
            document={document}
            sectionId={targetSection}
            sectionTitles={titles}
            onSectionChange={setChosenSection}
            onAdd={(reservedRowId) =>
              add(targetSection, insertReservedRowIntoSection(document, reservedRowId, targetSection))
            }
          />
        ) : null}
      </div>

      <div className={styles.totalBar}>
        <div className={styles.undo}>
          <Button size="sm" variant="outline" disabled={!history.canUndo} onClick={() => history.undo()}>
            Undo
          </Button>
          <Button size="sm" variant="outline" disabled={!history.canRedo} onClick={() => history.redo()}>
            Redo
          </Button>
        </div>
        <span>{document.grandTotal.label.trim() || "Total"}</span>
        <output className={styles.total}>
          {computed
            ? values?.currency
              ? formatMoney(computed.totalMinor, values.currency)
              : formatGroupedDecimal(computed.grandTotal.amount, computed.minorDigits)
            : "Unavailable"}
        </output>
      </div>

      <DeleteUsageModal
        open={pendingDelete !== null}
        itemName={pendingDelete?.name ?? ""}
        usages={pendingDelete ? findFormulaUsages(document, [pendingDelete.rowId]) : []}
        countsAsZero={
          pendingDelete !== null && Object.hasOwn(values?.templateRows ?? {}, pendingDelete.rowId)
        }
        permanent={pendingDelete !== null && isPermanent(pendingDelete.rowId)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) remove(pendingDelete.sectionId, pendingDelete.rowId);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
