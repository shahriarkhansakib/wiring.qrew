import type { DocumentError, InvoiceFields, InvoiceKind, TokenId } from "@/lib/formula";
import type { InvoiceDocument } from "@/lib/invoice-file-values";
import type { TemplateRows } from "@/lib/invoice-template-rows";

export interface InvoiceDocumentCapabilities {
  headerFields: boolean;
  rows: boolean;
  reservedRows: boolean;
  oneOffRows: boolean;
  arrange: boolean;
  formulas: boolean;
  sections: boolean;
  columns: boolean;
  constants: boolean;
  values: boolean;
  /** `false` on an invoice: the reserved catalog belongs to the template. Unset means `true`. */
  reservedCatalog?: boolean;
}

export const ALL_CAPABILITIES: InvoiceDocumentCapabilities = {
  headerFields: true,
  rows: true,
  reservedRows: true,
  oneOffRows: true,
  arrange: true,
  formulas: true,
  sections: true,
  columns: true,
  constants: true,
  values: true,
};

export const READ_ONLY_CAPABILITIES: InvoiceDocumentCapabilities = {
  headerFields: false,
  rows: false,
  reservedRows: false,
  oneOffRows: false,
  arrange: false,
  formulas: false,
  sections: false,
  columns: false,
  constants: false,
  values: false,
};

/** An invoice, not a template: `rows` (add template rows, lock) belongs to the template builder. */
export const INVOICE_EDITOR_CAPABILITIES: InvoiceDocumentCapabilities = {
  headerFields: false,
  rows: false,
  reservedCatalog: false,
  reservedRows: true,
  oneOffRows: true,
  arrange: true,
  formulas: true,
  sections: true,
  columns: true,
  constants: true,
  values: true,
};

export function resolveCapabilities(
  partial?: Partial<InvoiceDocumentCapabilities>,
): InvoiceDocumentCapabilities {
  if (!partial) return ALL_CAPABILITIES;
  return { ...ALL_CAPABILITIES, ...partial };
}

export function hasAnyCapability(caps: InvoiceDocumentCapabilities): boolean {
  return Object.values(caps).some(Boolean);
}

export interface ClientFieldOption {
  key: string;
  label: string;
}

/** A file custom field a header cell can read; a numeric one is offered to formulas. */
export interface FileFieldOption {
  key: string;
  label: string;
  numeric: boolean;
}

export interface ExpenseCategoryOption {
  /** The category's token: formulas name it as `EXP_<token>`. */
  token: string;
  name: string;
}

export interface InvoiceDocumentValues {
  /** File documents only. */
  fileFields?: readonly FileFieldOption[];
  expenseCategories?: readonly ExpenseCategoryOption[];
  headerValues?: Record<TokenId, string>;
  invoiceFields?: InvoiceFields;
  clientFields?: readonly ClientFieldOption[];
  minorDigits?: number;
  currency?: string;
  kind?: InvoiceKind;
  resolveExpenseCategory?: (tokenId: string) => string | undefined;
  /** Invoices only: rows of the template, which count as 0 once removed. */
  templateRows?: TemplateRows;
}

export interface EditHistoryControls {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undo: () => unknown;
  readonly redo: () => unknown;
  /**
   * For a screen that saves every edit: changes all steps at once. A deleted row that Qrew would
   * not take back leaves the history this way, after a question.
   */
  readonly rewriteDocument?: (update: (document: InvoiceDocument) => InvoiceDocument) => void;
}

export interface InvoiceDocumentEditorProps {
  document: InvoiceDocument;
  /** `group` names the place being typed in, for one undo step per place. */
  onChange: (next: InvoiceDocument, group?: string) => void;
  /** Undo kept by the screen; without it the editor keeps its own, for the document only. */
  history?: EditHistoryControls;
  documentKey?: string;
  values?: InvoiceDocumentValues;
  onChangeValues?: (next: InvoiceDocumentValues) => void;
  errors?: readonly DocumentError[];
  capabilities?: Partial<InvoiceDocumentCapabilities>;
}

export type FormulaTarget =
  | { kind: "column"; columnId: TokenId }
  | { kind: "row"; sectionId: TokenId | null; rowId: TokenId }
  | { kind: "charge"; sectionId: TokenId; chargeId: TokenId }
  | { kind: "subtotal"; sectionId: TokenId }
  | { kind: "grandTotal" };

export interface FormulaUsage {
  target: FormulaTarget;
  label: string;
  formula: string;
}
