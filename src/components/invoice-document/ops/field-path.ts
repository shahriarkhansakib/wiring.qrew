import type { InvoiceDocument } from "@/lib/invoice-file-values";

const FIELD_LABELS: Readonly<Record<string, string>> = {
  clientId: "Client",
  recipientName: "Recipient name",
  issueDate: "Issue date",
  dueDate: "Due date",
  paymentTerms: "Payment terms",
  exchangeRate: "Exchange rate",
};

/** A request path such as `document.sections.0.rows.1.cells.<id>`, in the words on the screen. */
export function describeFieldPath(path: string, document: InvoiceDocument): string {
  const [root, ...rest] = path.split(".");
  if (root === "headerValues") {
    return document.header.cells.find((c) => c.id === rest[0])?.label || "Header value";
  }
  if (root !== "document") return FIELD_LABELS[path] ?? path;

  const [part, index, inner, innerIndex, , columnId] = rest;
  const at = Number(index);
  const rowName = (where: string, row: string | undefined, column: string | undefined) => {
    const label = document.columns.find((c) => c.id === column)?.label;
    return `${where}, row ${Number(row) + 1}${label ? `, ${label}` : ""}`;
  };
  switch (part) {
    case "sections": {
      const section = document.sections[at];
      const name = section?.title.trim() || `Section ${at + 1}`;
      if (inner === "rows") return rowName(name, innerIndex, columnId);
      if (inner === "charges") {
        return `${name}, ${section?.charges[Number(innerIndex)]?.label || "charge"}`;
      }
      return name;
    }
    case "reservedRows":
      return rowName("Reserved rows", index, innerIndex);
    case "columns":
      return `Column ${document.columns[at]?.label || at + 1}`;
    case "constants":
      return `Constant ${document.constants[at]?.label || at + 1}`;
    case "header":
      return document.header.cells[Number(inner)]?.label || "Header";
    case "grandTotal":
      return "Total";
    default:
      return "Document";
  }
}

/** Why a save was refused, one `field: reason` per detail. */
export function saveErrorReasons(
  details: readonly { field?: string; message: string }[],
  document: InvoiceDocument,
): string[] {
  return details.map((d) =>
    d.field ? `${describeFieldPath(d.field, document)}: ${d.message}` : d.message,
  );
}
