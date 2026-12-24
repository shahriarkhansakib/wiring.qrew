import React from "react";
import { formatCellValue, formatGroupedDecimal } from "@/components/invoice-paper";
import { Button, QrewIcon } from "@/components/ui";
import type { Column, ComputedDocument, DocumentError, Row, Section } from "@/lib/formula";
import { rowLabel } from "@/lib/invoice-template-rows";
import { canDeleteRow, canEditRowCells } from "../ops/row-permissions";
import type { InvoiceDocumentCapabilities } from "../types";
import { FillCell } from "./FillCell";
import { reasonsOf } from "./formula-errors";
import styles from "./InvoiceDocumentFill.module.css";

interface FillSectionProps {
  readonly section: Section;
  readonly title: string;
  readonly columns: readonly Column[];
  /** The number of lines above this section. */
  readonly linesBefore: number;
  readonly computed: ComputedDocument | null;
  readonly capabilities: InvoiceDocumentCapabilities;
  readonly errorsByLocation: ReadonlyMap<string, readonly DocumentError[]>;
  readonly onCellChange: (rowId: string, columnId: string, value: string) => void;
  readonly onAddRow: () => void;
  readonly onDeleteRow: (rowId: string, name: string) => void;
  readonly onFocus: () => void;
}

const ALIGN: Record<Column["align"], string> = {
  left: styles.left,
  center: styles.center,
  right: styles.right,
};

const isTyped = (column: Column, row: Row) =>
  column.type !== "serial" &&
  column.formula === null &&
  !(column.role === "amount" && row.formula !== null);

/** The lines of one section: boxes for what a person types, plain text for the rest. */
export function FillSection({
  section,
  title,
  columns,
  linesBefore,
  computed,
  capabilities,
  errorsByLocation,
  onCellChange,
  onAddRow,
  onDeleteRow,
  onFocus,
}: FillSectionProps) {
  const totals = computed?.sections.find((s) => s.id === section.id);
  const minorDigits = computed?.minorDigits ?? 2;
  const money = (amount: string | undefined) =>
    amount === undefined ? "—" : formatGroupedDecimal(amount, minorDigits);
  const deletable = section.rows.some((row) => canDeleteRow(row, capabilities));
  // The totals sit under the amount, or under the last column when the amount comes first.
  const labelSpan = Math.max(1, columns.findIndex((c) => c.role === "amount"));
  const restSpan = columns.length - labelSpan - 1 + (deletable ? 1 : 0);

  return (
    <section
      className={styles.panel}
      aria-label={title}
      data-fill-section={section.id}
      tabIndex={-1}
      onFocus={onFocus}
    >
      <h3 className={styles.sectionTitle}>{title}</h3>
      {section.rows.length === 0 ? <p className={styles.empty}>No lines yet.</p> : null}
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          {section.rows.length > 0 ? (
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.id} scope="col" className={ALIGN[column.align]}>
                    {column.label}
                  </th>
                ))}
                {deletable ? (
                  <th scope="col">
                    <span className="sr-only">Delete</span>
                  </th>
                ) : null}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {section.rows.map((row, index) => {
              const line = linesBefore + index + 1;
              const name = rowLabel(row, columns) || `line ${line}`;
              const cells = totals?.rows.find((r) => r.id === row.id)?.cells;
              const editable = canEditRowCells(row, capabilities);
              const reasons = reasonsOf(errorsByLocation.get(`row:${section.id}:${row.id}`));
              return (
                <React.Fragment key={row.id}>
                <tr data-location={`row:${section.id}:${row.id}`}>
                  {columns.map((column) => {
                    const typed = isTyped(column, row);
                    const raw = row.cells[column.id] ?? "";
                    return (
                      <td
                        key={column.id}
                        className={`${ALIGN[column.align]} ${styles[column.type] ?? ""}`.trim()}
                      >
                        {typed && editable ? (
                          <FillCell
                            column={column}
                            value={raw}
                            label={`${column.label}, line ${line}`}
                            errors={errorsByLocation.get(`cell:${section.id}:${row.id}:${column.id}`)}
                            onChange={(value) => onCellChange(row.id, column.id, value)}
                          />
                        ) : column.type === "serial" ? (
                          (cells?.[column.id] ?? String(line))
                        ) : (
                          formatCellValue(cells?.[column.id] ?? (typed ? raw : "—"), column, minorDigits)
                        )}
                      </td>
                    );
                  })}
                  {deletable ? (
                    <td className={styles.actions}>
                      {canDeleteRow(row, capabilities) ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          iconOnly
                          title="Delete line"
                          aria-label={`Delete ${name}`}
                          onClick={() => onDeleteRow(row.id, name)}
                        >
                          <QrewIcon name="trash" size={14} />
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
                {reasons.length > 0 ? (
                  <tr>
                    <td colSpan={columns.length + (deletable ? 1 : 0)} className={styles.error}>
                      {reasons.join(" ")}
                    </td>
                  </tr>
                ) : null}
                </React.Fragment>
              );
            })}
          </tbody>
          <tfoot>
            {[
              ...section.charges.map((charge) => ({
                id: charge.id,
                label: charge.label,
                amount: totals?.charges.find((c) => c.id === charge.id)?.amount,
              })),
              { id: section.id, label: section.subtotal.label, amount: totals?.subtotal.amount },
            ].map(({ id, label, amount }) => (
              <tr key={id}>
                <th scope="row" colSpan={labelSpan} className={styles.right}>
                  {label || "Subtotal"}
                </th>
                <td className={`${styles.right} ${styles.number}`}>{money(amount)}</td>
                {restSpan > 0 ? <td colSpan={restSpan} /> : null}
              </tr>
            ))}
          </tfoot>
        </table>
      </div>
      {capabilities.oneOffRows ? (
        <div>
          <Button
            size="sm"
            variant="outline"
            leftIcon={<QrewIcon name="plus" size={14} />}
            onClick={onAddRow}
          >
            Add a line
          </Button>
        </div>
      ) : null}
    </section>
  );
}
