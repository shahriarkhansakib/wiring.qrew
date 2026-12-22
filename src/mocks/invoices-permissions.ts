/** Which key an action on an invoice needs; `rows.*` and `structure.*` are shared by both kinds. */
import type { InvoiceKind } from "@/contracts/qrew1/invoices";

export type InvoiceAction =
  | "create"
  | "update"
  | "issue"
  | "void"
  | "reviseValues"
  | "reviseStructure";

const SUFFIX: Record<InvoiceAction, string> = {
  create: "create",
  update: "update",
  issue: "issue",
  void: "void",
  reviseValues: "revise.values",
  reviseStructure: "revise.structure",
};

export function invoicePermission(kind: InvoiceKind, action: InvoiceAction): string {
  return `office.invoice.${kind === "file" ? "file" : "general"}.${SUFFIX[action]}`;
}
