import type {
  ComputedInvoice,
  InvoiceDocument,
  InvoiceDocumentType,
  InvoiceHeaderValues,
  InvoiceKind,
  InvoiceStatus,
} from "@/contracts/qrew1/invoices";
import type { DataStore } from "@/lib/data-store";

export interface StoredInvoiceRevision {
  id: string;
  invoiceId: string;
  revisionNo: number;
  document: InvoiceDocument;
  computedSnapshot: ComputedInvoice;
  totalMinor: number;
  reason: string | null;
  authorId: string | null;
  createdAt: string;
}

export interface StoredInvoice {
  id: string;
  kind: InvoiceKind;
  templateId: string;
  /** Set exactly when `kind` is `file`. */
  fileId: string | null;
  templateVersionNo: number;
  documentType: InvoiceDocumentType;
  /** Its template's when it was made; `null` is the office currency. */
  currency: string | null;
  status: InvoiceStatus;
  draftNumber: string;
  issuedNumber: string | null;
  clientId: string | null;
  recipientName: string | null;
  document: InvoiceDocument;
  headerValues: InvoiceHeaderValues;
  issueDate: string | null;
  dueDate: string | null;
  paymentTerms: string | null;
  exchangeRate: string | null;
  lockVersion: number;
  revisionNo: number;
  computedSnapshot: ComputedInvoice | null;
  totalMinor: number;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  revisions: StoredInvoiceRevision[];
  createdAt: string;
  updatedAt: string;
}

export interface OfficeInvoicesState {
  invoices: StoredInvoice[];
  draftSeq: number;
  issuedSeq: number;
}

export interface InvoiceContext {
  db: DataStore;
  tenantId: string;
  officeId: string;
}
