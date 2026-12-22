import { isApiError } from "@/api";
import type { InvoiceDocumentCapabilities } from "@/components/invoice-document";
import type { OfficeAssignmentDto } from "@/contracts";
import type {
  InvoiceDto,
  InvoiceListItemDto,
  InvoiceProblem,
  InvoiceStatus,
  InvoiceTemplateListItemDto,
  UpdateInvoiceRequest,
} from "@/contracts/qrew1/invoices";

export interface InvoicePermissions {
  update: boolean;
  reviseValues?: boolean;
  reviseStructure?: boolean;
  rowsReserved: boolean;
  rowsCustom: boolean;
  rowsArrange: boolean;
  formulas: boolean;
  sections: boolean;
  columns: boolean;
}

/** The editor's capabilities from Qrew's keys (`values` is `general.update`; `rows` is template-only). */
export function toCapabilities(can: InvoicePermissions): InvoiceDocumentCapabilities {
  return {
    values: can.update,
    rows: false,
    reservedRows: can.update && can.rowsReserved,
    reservedCatalog: false,
    oneOffRows: can.update && can.rowsCustom,
    arrange: can.update && can.rowsArrange,
    formulas: can.update && can.formulas,
    constants: can.update && can.formulas,
    sections: can.update && can.sections,
    headerFields: can.update && can.sections,
    columns: can.update && can.columns,
  };
}

/**
 * Capabilities while revising an issued invoice: `values` from `revise.values`; every other
 * capability requires `revise.values`, `revise.structure`, AND its own key. `rows` and
 * `reservedCatalog` stay `false`.
 */
export function toRevisionCapabilities(can: InvoicePermissions): InvoiceDocumentCapabilities {
  const values = Boolean(can.reviseValues);
  const structure = values && Boolean(can.reviseStructure);
  return {
    values,
    rows: false,
    reservedRows: structure && can.rowsReserved,
    reservedCatalog: false,
    oneOffRows: structure && can.rowsCustom,
    arrange: structure && can.rowsArrange,
    formulas: structure && can.formulas,
    constants: structure && can.formulas,
    sections: structure && can.sections,
    headerFields: structure && can.sections,
    columns: structure && can.columns,
  };
}

export function todayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function problemLocationSummary(problem: InvoiceProblem): string {
  const loc = problem.location;
  switch (loc.kind) {
    case "row":
      return "Line item";
    case "charge":
      return "Section charge";
    case "subtotal":
      return "Section subtotal";
    case "column":
      return "Column formula";
    case "constant":
      return "Constant";
    case "header":
      return "Header cell";
    case "grandTotal":
      return "Grand total";
    default:
      return "Document";
  }
}

export function safePdfFilename(number: string): string {
  return `${number.replace(/[\\/:*?"<>|\x00-\x1f]/g, "-")}.pdf`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Revision `authorId` is the tenant membership id; non-office authors (e.g. org owner) have no name here. */
export function buildAuthorNameMap(
  members: readonly OfficeAssignmentDto[] | undefined,
  canReadMembers: boolean,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!canReadMembers || !members) return map;
  for (const assignment of members) {
    map.set(assignment.membershipId, assignment.userName);
  }
  return map;
}

/** The editable part of a draft: everything a save sends except the lock version. */
export type InvoiceDraft = Omit<UpdateInvoiceRequest, "lockVersion">;

export function toDraft(invoice: InvoiceDto): InvoiceDraft {
  return {
    document: invoice.document,
    headerValues: invoice.headerValues,
    clientId: invoice.clientId,
    recipientName: invoice.recipientName,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paymentTerms: invoice.paymentTerms,
    exchangeRate: invoice.exchangeRate,
  };
}

export interface SaveErrorView {
  title: string;
  description?: string;
  /** Messages for the inputs beside them, by request field. */
  fields: Partial<Record<"dueDate" | "paymentTerms" | "exchangeRate" | "recipientName" | "clientId", string>>;
  /** Locked rows the server refused to change. */
  lockedRowIds: string[];
}

const FIELD_NAMES = ["dueDate", "paymentTerms", "exchangeRate", "recipientName", "clientId"] as const;

export function toSaveError(error: unknown): SaveErrorView {
  if (!isApiError(error)) {
    return { title: "Could not save", description: "Try again.", fields: {}, lockedRowIds: [] };
  }
  const fields: SaveErrorView["fields"] = {};
  const lockedRowIds: string[] = [];
  const rest: string[] = [];
  for (const detail of error.details) {
    const field = FIELD_NAMES.find((name) => name === detail.field);
    if (field) fields[field] = detail.message;
    else if (detail.field?.startsWith("rows.")) lockedRowIds.push(detail.field.slice(5));
    else rest.push(detail.field ? `${detail.field}: ${detail.message}` : detail.message);
  }
  return {
    title: error.status === 403 ? "You cannot make this change" : "Could not save",
    description: [error.message, ...rest].join(" · "),
    fields,
    lockedRowIds,
  };
}

export function invoiceNumber(invoice: Pick<InvoiceListItemDto, "issuedNumber" | "draftNumber">): string {
  return invoice.issuedNumber ?? invoice.draftNumber;
}

export const STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: "Draft",
  issued: "Issued",
  void: "Void",
};

export const STATUS_VARIANTS = {
  draft: "neutral",
  issued: "success",
  void: "danger",
} as const;

/**
 * The problems that stop issuing or revising. A file value that no formula reads is reported
 * while the invoice still computes, and the server accepts it.
 */
export function blockingProblems<T extends { code: string }>(problems: readonly T[]): T[] {
  return problems.filter((p) => !p.code.startsWith("FILE_VALUE_"));
}

/** Only active, published templates of the kind can start an invoice; the default comes first. */
export function creatableTemplates(
  items: readonly InvoiceTemplateListItemDto[],
  kind: "general" | "file" = "general",
): InvoiceTemplateListItemDto[] {
  return items
    .filter((t) => t.kind === kind && t.status === "active" && t.latestVersionNo > 0)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name));
}
