/**
 * The file of a `file` invoice (Qrew#166): which file can be billed, whom it is billed to and
 * the values the document reads from it.
 */
import { convertToInvoiceCurrency, type FileDto } from "@/contracts";
import type { InvoiceDocument, InvoiceProblem } from "@/contracts/qrew1/invoices";
import {
  fillFileCells,
  minorToDecimal,
  type InvoiceFileValues,
} from "@/lib/invoice-file-values";
import { currencyExponent } from "@/lib/money";
import { errorResponse } from "./http";
import { getOpsFilesOfficeState } from "./ops-files-state";
import { resolveOffice } from "./office-state";
import { findClient, officeCurrency, type InvoiceContext, type StoredInvoice } from "./invoices-state";

export function findInvoiceFile(
  { db, tenantId, officeId }: InvoiceContext,
  fileId: string,
): FileDto | undefined {
  return getOpsFilesOfficeState(db, tenantId, officeId).files.find(
    (f) => f.id.toLowerCase() === fileId.toLowerCase(),
  );
}

export const fileNotFound = () =>
  errorResponse(404, "FILE_NOT_FOUND", "File was not found in this office");

/** A new invoice is not made for a file that is over with. A completed one can still be billed. */
export function fileBillableError(file: FileDto): Response | null {
  if (file.archivedAt !== null) {
    return errorResponse(409, "RECORD_ARCHIVED", "Cannot invoice an archived file");
  }
  if (file.lifecycle === "cancelled") {
    return errorResponse(409, "FILE_CANCELLED", "Cannot invoice a cancelled file");
  }
  return null;
}

/** While the file has a client, its invoice can be billed to that client only. */
export function fileClientError(file: FileDto, clientId: string | null): Response | null {
  if (file.clientId === null || clientId === file.clientId) return null;
  return errorResponse(422, "FILE_CLIENT_MISMATCH", "The invoice of a file is billed to the file client", [
    { field: "clientId", message: "Use the client of the file" },
  ]);
}

/** `EXP_<TOKEN>` is the file's non-voided expenses of that category, `0` when there are none. */
export function readFileValues(
  context: InvoiceContext,
  file: FileDto,
  currency: string,
): InvoiceFileValues {
  const resolved = resolveOffice(context.db, { officeId: context.officeId });
  const office = "state" in resolved ? resolved.state : null;
  const totals = new Map<string, number>();
  for (const expense of office?.expenses ?? []) {
    if (expense.fileId !== file.id || expense.status === "voided") continue;
    totals.set(expense.categoryId, (totals.get(expense.categoryId) ?? 0) + expense.amountMinor);
  }
  return {
    number: file.displayNumber,
    title: file.title,
    stage: file.stageName,
    // The client's name as it is now, not the copy the file holds.
    clientName: file.clientId
      ? (findClient(context, file.clientId)?.name ?? file.clientName)
      : null,
    fields: file.fields,
    expenses: Object.fromEntries(
      (office?.expenseCategories ?? []).map(({ id, token }) => [
        `EXP_${token}`,
        minorToDecimal(totals.get(id) ?? 0, currency),
      ]),
    ),
  };
}

/**
 * Fills the file cells and gives the expense totals the formulas read. A printed cell or total
 * (`frozen`) wins over the file's, and freezes with or without a client.
 */
export function fileInputs(
  context: InvoiceContext,
  invoice: Pick<StoredInvoice, "fileId" | "currency" | "exchangeRate"> & {
    document: InvoiceDocument;
  },
  headerValues: Record<string, string>,
  frozen?: { cells: Readonly<Record<string, string>>; expenses: Readonly<Record<string, string>> },
): {
  blocked: boolean;
  problems: InvoiceProblem[];
  /** In the invoice's currency; `undefined` when its exchange rate is missing. */
  expenseOf: (token: string) => string | undefined;
  officeExpenses: Readonly<Record<string, string>>;
} {
  const file = invoiceFile(context, invoice);
  const values = file && readFileValues(context, file, officeCurrency(context));
  const cells = fillFileCells(invoice.document, headerValues, values, frozen?.cells);
  const expenses: Record<string, string> = { ...values?.expenses, ...frozen?.expenses };
  return {
    ...cells,
    officeExpenses: expenses,
    expenseOf: (token) => {
      if (!Object.hasOwn(expenses, token)) return undefined;
      const value = expenses[token]!;
      if (!invoice.currency) return value;
      if (!invoice.exchangeRate) return undefined;
      return convertToInvoiceCurrency(value, invoice.exchangeRate, currencyExponent(invoice.currency));
    },
  };
}

export function invoiceFile(
  context: InvoiceContext,
  invoice: Pick<StoredInvoice, "fileId">,
): FileDto | null {
  return (invoice.fileId && findInvoiceFile(context, invoice.fileId)) || null;
}

export function fileValuesRefused(): Response {
  return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
    { field: "document", message: "Only a file invoice can read file values or expenses" },
  ]);
}

export function invalidFileId(message: string): Response {
  return errorResponse(422, "VALIDATION_ERROR", "Request validation failed", [
    { field: "fileId", message },
  ]);
}
