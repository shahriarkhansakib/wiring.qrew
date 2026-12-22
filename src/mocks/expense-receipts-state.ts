import {
  ReceiptContentTypeSchema,
  type ReceiptContentType,
  type ReceiptDto,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";

/** Its own segment: product images keep the public `mock-storage`, receipts are private. */
export const MOCK_PRIVATE_SEGMENT = "mock-private-storage";
export const RECEIPT_URL_TTL_MS = 5 * 60 * 1000;

export interface MockReceiptUpload {
  contentType: ReceiptContentType;
  /** The size the caller announced; the PUT must match it exactly. */
  bytes: number;
  expiresAt: number;
  /** The uploaded file; `null` until the PUT arrives. */
  data: ArrayBuffer | null;
}

export interface MockReceipt extends ReceiptDto {
  data: ArrayBuffer;
}

interface ReceiptState {
  /** By storage key, until confirmed. */
  uploads: Map<string, MockReceiptUpload>;
  /** Keys that became a receipt, so a repeated confirm is recognised. */
  confirmed: Set<string>;
  receipts: MockReceipt[];
}

// Files live in memory, like product images: a reload drops them.
const states = new WeakMap<DataStore, ReceiptState>();

export function getReceiptState(db: DataStore): ReceiptState {
  let state = states.get(db);
  if (!state) {
    state = { uploads: new Map(), confirmed: new Set(), receipts: [] };
    states.set(db, state);
  }
  return state;
}

const EXTENSIONS: Record<ReceiptContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** `uploads/receipts/{tenantId}/{officeId}/{expenseId}/` as in Qrew. */
export function uploadKeyPrefix(tenantId: string, officeId: string, expenseId: string): string {
  return `uploads/receipts/${tenantId}/${officeId}/${expenseId}/`;
}

export function uploadKey(prefix: string, id: string, contentType: ReceiptContentType): string {
  return `${prefix}${id}.${EXTENSIONS[contentType]}`;
}

/** The id and type of an upload key issued for this expense, or `null`. */
export function parseUploadKey(
  key: string,
  prefix: string
): { id: string; contentType: ReceiptContentType } | null {
  if (!key.startsWith(prefix)) return null;
  const [id, extension, ...rest] = key.slice(prefix.length).split(".");
  const contentType = ReceiptContentTypeSchema.options.find((t) => EXTENSIONS[t] === extension);
  return id && contentType && rest.length === 0 ? { id, contentType } : null;
}

const matches = (bytes: Uint8Array, signature: string, offset = 0): boolean =>
  [...signature].every((char, i) => bytes[offset + i] === char.charCodeAt(0));

/** The type the first bytes of a file say it is, or `null` for anything not accepted. */
export function detectContentType(data: ArrayBuffer): ReceiptContentType | null {
  const start = new Uint8Array(data.slice(0, 12));
  if (matches(start, "\xff\xd8\xff")) return "image/jpeg";
  if (matches(start, "\x89PNG\r\n\x1a\n")) return "image/png";
  if (matches(start, "RIFF") && matches(start, "WEBP", 8)) return "image/webp";
  if (matches(start, "%PDF-")) return "application/pdf";
  return null;
}
