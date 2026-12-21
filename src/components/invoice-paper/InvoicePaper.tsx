import React from "react";
import { Input, Select } from "@/components/ui";
import type { ComputedInvoice, InvoiceStatus } from "@/contracts/qrew1/invoices";
import type { ComputedColumn } from "@/lib/formula";
import { cleanOptionalText, formatCellValue, formatCurrencyAmount, formatGroupedDecimal } from "./format";
import { buildHeaderGridRows, computeColumnWidths } from "./header-grid";
import styles from "./InvoicePaper.module.css";

export interface InvoicePaperInteractiveHeaderInput {
  type: "text" | "number" | "date";
  value: string;
  onChange: (value: string) => void;
}

export interface InvoicePaperInteractiveCell {
  value: string;
  options?: readonly string[];
  onChange: (value: string) => void;
}

export interface InvoicePaperInteractiveProps {
  headerInputs: Readonly<Record<string, InvoicePaperInteractiveHeaderInput>>;
  editableCells: Readonly<Record<string, InvoicePaperInteractiveCell>>;
}

export interface InvoicePaperMeta {
  officeName: string;
  templateName: string;
  invoiceNumber?: string | null;
  issueDate?: string | null;
  dueDate?: string | null;
  paymentTerms?: string | null;
  status: InvoiceStatus;
  revision?: number;
  voidReason?: string | null;
}

export interface InvoicePaperProps {
  invoice: ComputedInvoice;
  meta: InvoicePaperMeta;
  className?: string;
  interactive?: InvoicePaperInteractiveProps;
}

function alignClass(align: ComputedColumn["align"]): string {
  if (align === "right") return styles.alignRight;
  if (align === "center") return styles.alignCenter;
  return styles.alignLeft;
}

export function InvoicePaper({ invoice, meta, className, interactive }: InvoicePaperProps) {
  const issuerName = cleanOptionalText(meta.officeName) ?? "";
  const templateName = cleanOptionalText(meta.templateName);
  const billedTo = cleanOptionalText(invoice.billedTo);
  const invoiceNumber = cleanOptionalText(meta.invoiceNumber);
  const issueDate = cleanOptionalText(meta.issueDate ?? invoice.issueDate);
  const dueDate = cleanOptionalText(meta.dueDate ?? invoice.dueDate);
  const paymentTerms = cleanOptionalText(meta.paymentTerms ?? invoice.paymentTerms);
  const exchangeRate = cleanOptionalText(invoice.exchangeRate);
  const voidReason = cleanOptionalText(meta.voidReason);
  const revision = typeof meta.revision === "number" && meta.revision > 0 ? meta.revision : 0;

  const isDraft = meta.status === "draft";
  const isVoid = meta.status === "void";
  const watermarkText = isVoid ? "VOID" : isDraft ? "DRAFT" : null;

  const headerRows = invoice.header.cells.length > 0 ? buildHeaderGridRows(invoice.header) : [];
  const colWidths = computeColumnWidths(invoice.columns);
  const colCount = Math.max(1, invoice.columns.length);

  const hasColumnTotals = invoice.columns.some(
    (col) => col.totaled && invoice.columnTotals[col.id] !== undefined
  );
  const firstNonTotaledIndex = invoice.columns.findIndex((col) => !col.totaled);

  const metaEntries: Array<{ label: string; value: string }> = [];
  if (invoiceNumber) metaEntries.push({ label: "Invoice #", value: invoiceNumber });
  if (issueDate) metaEntries.push({ label: "Issue date", value: issueDate });
  if (dueDate) metaEntries.push({ label: "Due date", value: dueDate });
  if (exchangeRate) metaEntries.push({ label: "Exchange rate", value: exchangeRate });

  const paperClassName = className ? `${styles.paper} ${className}` : styles.paper;

  return (
    <div className={styles.scrollFrame}>
      <article className={paperClassName} data-status={meta.status}>
        {watermarkText && (
          <div
            className={`${styles.watermark} ${isVoid ? styles.watermarkVoid : styles.watermarkDraft}`}
            aria-hidden="true"
          >
            {watermarkText}
          </div>
        )}

        <header className={styles.titleBlock}>
          <div className={styles.titleLeft}>
            {issuerName && <h1 className={styles.issuerName}>{issuerName}</h1>}
            {templateName && <p className={styles.templateName}>{templateName}</p>}
            {billedTo && (
              <div className={styles.billedTo}>
                <span className={styles.metaLabel}>Billed to</span>
                <span className={styles.billedToName}>{billedTo}</span>
              </div>
            )}
          </div>

          <div className={styles.titleRight}>
            {(isDraft || isVoid || revision > 0) && (
              <div className={styles.statusRow}>
                {isDraft && <span className={styles.statusDraft}>DRAFT</span>}
                {isVoid && <span className={styles.statusVoid}>VOID</span>}
                {revision > 0 && <span className={styles.revisionBadge}>Revision {revision}</span>}
              </div>
            )}

            {metaEntries.length > 0 && (
              <dl className={styles.metaList}>
                {metaEntries.map((entry) => (
                  <div key={entry.label} className={styles.metaRow}>
                    <dt className={styles.metaLabel}>{entry.label}</dt>
                    <dd className={styles.metaValue}>{entry.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </header>

        {isVoid && voidReason && (
          <div className={styles.voidNotice} role="note">
            <span className={styles.voidNoticeLabel}>Void reason:</span>{" "}
            <span>{voidReason}</span>
          </div>
        )}

        {headerRows.length > 0 && (
          <section className={styles.headerSection} aria-label="Invoice details">
            <table className={styles.headerTable}>
              <tbody>
                {headerRows.map((row, rowIndex) => (
                  <tr key={`header-row-${rowIndex}`}>
                    {row.map((cell) => {
                      const label = cleanOptionalText(cell.label);
                      const value = cleanOptionalText(cell.value);
                      const interactiveHeader = interactive?.headerInputs[cell.id];
                      return (
                        <td
                          key={cell.id}
                          rowSpan={cell.rowspan > 1 ? cell.rowspan : undefined}
                          colSpan={cell.colspan > 1 ? cell.colspan : undefined}
                          className={
                            cell.isPlaceholder && !interactiveHeader
                              ? styles.headerCellEmpty
                              : styles.headerCell
                          }
                        >
                          {label && <span className={styles.headerCellLabel}>{label}</span>}
                          {interactiveHeader ? (
                            <Input
                              size="sm"
                              type={interactiveHeader.type === "date" ? "date" : "text"}
                              inputMode={interactiveHeader.type === "number" ? "decimal" : undefined}
                              className={interactiveHeader.type === "number" ? styles.monoInput : undefined}
                              value={interactiveHeader.value}
                              placeholder={`Sample ${label ?? "value"}`}
                              aria-label={label ?? "Header input"}
                              onChange={(e) => interactiveHeader.onChange(e.target.value)}
                            />
                          ) : (
                            value && <span className={styles.headerCellValue}>{value}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        <section className={styles.itemsSection} aria-label="Line items">
          <table className={styles.itemsTable}>
            <colgroup>
              {invoice.columns.map((col, idx) => {
                const width = colWidths[idx];
                return (
                  <col
                    key={col.id}
                    className={width ? styles.weightedCol : undefined}
                    style={{ "--local-col-width": width ?? "auto" }}
                  />
                );
              })}
            </colgroup>

            <thead>
              <tr>
                {invoice.columns.map((col) => (
                  <th
                    key={col.id}
                    scope="col"
                    className={`${styles.itemsHeadCell} ${alignClass(col.align)}`}
                  >
                    {col.role === "amount"
                      ? `${col.label} (${invoice.currency})`
                      : col.label}
                  </th>
                ))}
              </tr>
            </thead>

            {invoice.sections.map((section) => {
              const sectionTitle = cleanOptionalText(section.title);
              return (
                <tbody key={section.id}>
                  {sectionTitle && (
                    <tr className={styles.sectionTitleRow}>
                      <th colSpan={colCount} scope="colgroup" className={styles.sectionTitleCell}>
                        {sectionTitle}
                      </th>
                    </tr>
                  )}

                  {section.rows.map((row) => (
                    <tr key={row.id} className={styles.dataRow}>
                      {invoice.columns.map((col) => {
                        const interactiveCell = interactive?.editableCells[`${row.id}:${col.id}`];
                        const formatted = formatCellValue(
                          row.cells[col.id],
                          col,
                          invoice.minorDigits
                        );
                        const isNumeric = col.type === "number" || col.type === "serial";
                        return (
                          <td
                            key={col.id}
                            className={`${styles.dataCell} ${alignClass(col.align)} ${
                              isNumeric ? styles.numericCell : styles.textCell
                            }`}
                          >
                            {interactiveCell ? (
                              col.type === "select" && interactiveCell.options ? (
                                <Select
                                  size="sm"
                                  value={interactiveCell.value}
                                  aria-label={col.label}
                                  options={[
                                    { value: "", label: "Select..." },
                                    ...interactiveCell.options.map((opt) => ({ value: opt, label: opt })),
                                  ]}
                                  onChange={(e) => interactiveCell.onChange(e.target.value)}
                                />
                              ) : (
                                <Input
                                  size="sm"
                                  type={col.type === "date" ? "date" : "text"}
                                  inputMode={col.type === "number" ? "decimal" : undefined}
                                  className={col.type === "number" ? styles.monoInput : undefined}
                                  value={interactiveCell.value}
                                  aria-label={col.label}
                                  onChange={(e) => interactiveCell.onChange(e.target.value)}
                                />
                              )
                            ) : (
                              formatted
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {section.charges.map((charge) => (
                    <tr key={charge.id} className={styles.chargeRow}>
                      {colCount > 1 && (
                        <td colSpan={colCount - 1} className={styles.chargeLabelCell}>
                          {charge.label}
                        </td>
                      )}
                      <td className={`${styles.chargeAmountCell} ${styles.alignRight}`}>
                        {colCount === 1 ? `${charge.label}: ` : ""}
                        {formatCurrencyAmount(charge.amount, invoice.currency, invoice.minorDigits)}
                      </td>
                    </tr>
                  ))}

                  <tr className={styles.subtotalRow}>
                    {colCount > 1 && (
                      <td colSpan={colCount - 1} className={styles.subtotalLabelCell}>
                        {section.subtotal.label}
                      </td>
                    )}
                    <td className={`${styles.subtotalAmountCell} ${styles.alignRight}`}>
                      {colCount === 1 ? `${section.subtotal.label}: ` : ""}
                      {formatCurrencyAmount(
                        section.subtotal.amount,
                        invoice.currency,
                        invoice.minorDigits
                      )}
                    </td>
                  </tr>
                </tbody>
              );
            })}

            {hasColumnTotals && (
              <tbody>
                <tr className={styles.columnTotalsRow}>
                  {invoice.columns.map((col, idx) => {
                    const rawTotal = col.totaled ? invoice.columnTotals[col.id] : undefined;
                    let cellContent = "";
                    if (rawTotal !== undefined) {
                      cellContent =
                        col.role === "amount"
                          ? formatCurrencyAmount(rawTotal, invoice.currency, invoice.minorDigits)
                          : formatGroupedDecimal(rawTotal);
                    } else if (idx === firstNonTotaledIndex) {
                      cellContent = "Totals";
                    }
                    return (
                      <td
                        key={col.id}
                        className={`${styles.columnTotalCell} ${alignClass(col.align)} ${
                          rawTotal !== undefined ? styles.numericCell : ""
                        }`}
                      >
                        {cellContent}
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            )}
          </table>
        </section>

        <section className={styles.grandTotalBar} aria-label={invoice.grandTotal.label}>
          <span className={styles.grandTotalLabel}>{invoice.grandTotal.label}</span>
          <span className={styles.grandTotalAmount}>
            {formatCurrencyAmount(invoice.grandTotal.amount, invoice.currency, invoice.minorDigits)}
          </span>
        </section>

        {paymentTerms && (
          <section className={styles.termsBlock} aria-label="Payment terms">
            <h2 className={styles.termsHeading}>Payment terms</h2>
            <p className={styles.termsBody}>{paymentTerms}</p>
          </section>
        )}
      </article>
    </div>
  );
}
