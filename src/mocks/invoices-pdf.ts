import type { ComputedInvoice } from "@/contracts/qrew1/invoices";

export interface PdfWarningMeta {
  readonly officeName: string;
  readonly templateName: string;
  readonly number: string;
  readonly paymentTerms: string | null;
  readonly voidReason: string | null;
}

/**
 * Mirrors Qrew's `printable-text.ts`: standard PDF fonts (WinAnsi/Latin-1) cannot render
 * characters outside basic ASCII + Latin-1 supplement (e.g. Bangla `\u0980-\u09FF`). Returns
 * the labels of fields that would print `?` characters in the server-rendered PDF.
 */
function hasUnsupportedChars(value: string): boolean {
  for (const ch of value.normalize("NFC")) {
    if (ch === "\n" || ch === "\t" || ch === "\r") continue;
    const code = ch.codePointAt(0) ?? 0;
    const asciiPrintable = code >= 0x20 && code <= 0x7e;
    const latin1Printable = code >= 0xa0 && code <= 0xff;
    if (!asciiPrintable && !latin1Printable) return true;
  }
  return false;
}

export function detectPdfWarnings(
  invoice: ComputedInvoice,
  meta: PdfWarningMeta,
): string[] {
  const fields = new Set<string>();
  const check = (value: string | null | undefined, label: string) => {
    if (value && hasUnsupportedChars(value)) fields.add(label);
  };

  check(meta.officeName, "Office name");
  check(meta.templateName, "Template name");
  check(meta.number, "Number");
  check(meta.paymentTerms, "Payment terms");
  check(meta.voidReason, "Void reason");
  check(invoice.billedTo, "Billed to");

  for (const cell of invoice.header.cells) {
    const place = `(row ${cell.row + 1}, column ${cell.col + 1})`;
    check(cell.label, `Header label ${place}`);
    check(cell.value, cell.label || `Header cell ${place}`);
  }

  invoice.columns.forEach((column, index) => {
    check(column.label, `Column ${index + 1} heading`);
  });

  let rowNumber = 0;
  invoice.sections.forEach((section, s) => {
    check(section.title, `Section ${s + 1} title`);
    for (const row of section.rows) {
      rowNumber += 1;
      for (const column of invoice.columns) {
        check(row.cells[column.id], `${column.label} (row ${rowNumber})`);
      }
    }
    section.charges.forEach((charge, c) => {
      check(charge.label, `Section ${s + 1} charge ${c + 1}`);
    });
    check(section.subtotal.label, `Section ${s + 1} subtotal label`);
  });

  check(invoice.grandTotal.label, "Grand total label");
  return [...fields];
}

export function safePdfFilename(number: string): string {
  return `${number.replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")}.pdf`;
}

export function pdfAttachmentHeader(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/** Minimal valid PDF-1.4 payload for the mock download endpoint. */
export function buildMinimalPdfBytes(number: string, billedTo: string | null): Uint8Array {
  const line = `Invoice ${number}${billedTo ? ` - ${billedTo}` : ""}`
    .replace(/[^\x20-\x7e]/g, "?")
    .replace(/[()\\]/g, "\\$&");
  const stream = `BT /F1 12 Tf 72 720 Td (${line}) Tj ET`;
  const pdf = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${stream.length} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    "trailer << /Root 1 0 R >>",
    "%%EOF",
  ].join("\n");
  return new TextEncoder().encode(pdf);
}
