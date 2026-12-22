import { isApiError } from "@/api";
import {
  MAX_EXPENSE_RECEIPTS,
  MAX_RECEIPT_BYTES,
  ReceiptContentTypeSchema,
  type ReceiptContentType,
} from "@/contracts";

const MAX_RECEIPT_MB = MAX_RECEIPT_BYTES / (1024 * 1024);

const TYPE_LABELS: Record<ReceiptContentType, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "application/pdf": "PDF",
};

/** For the file input; the same list makes phones offer the camera and convert HEIC to JPEG. */
export const RECEIPT_ACCEPT = ReceiptContentTypeSchema.options.join(",");

export const RECEIPT_RULES = `JPEG, PNG, WebP or PDF, at most ${MAX_RECEIPT_MB} MB.`;

export const RECEIPT_LIMIT_MESSAGE = `This expense has ${MAX_EXPENSE_RECEIPTS} receipts, the most allowed. Delete one to attach another.`;

export function receiptTypeLabel(type: ReceiptContentType): string {
  return TYPE_LABELS[type];
}

export function formatReceiptSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Why a chosen file is refused before any upload, or `null`. */
export function checkReceiptFile(file: { type: string; size: number }): string | null {
  if (!ReceiptContentTypeSchema.safeParse(file.type).success) {
    return `This file type is not accepted. Choose a ${RECEIPT_RULES}`;
  }
  if (file.size <= 0) return "This file is empty. Choose another one.";
  if (file.size > MAX_RECEIPT_BYTES) {
    return `This file is ${formatReceiptSize(file.size)}. A receipt can be at most ${MAX_RECEIPT_MB} MB.`;
  }
  return null;
}

export function isReceiptsNotConfigured(error: unknown): boolean {
  return isApiError(error) && error.code === "RECEIPTS_NOT_CONFIGURED";
}

const CODE_MESSAGES: Record<string, string> = {
  RECEIPT_TYPE_UNSUPPORTED: `This file type is not accepted. Choose a ${RECEIPT_RULES}`,
  RECEIPT_LIMIT_REACHED: RECEIPT_LIMIT_MESSAGE,
  EXPENSE_VOIDED: "This expense has been voided, so its receipts can no longer be changed.",
  RECEIPT_CONTENT_MISMATCH:
    "The file's contents do not match its type. It may be damaged or renamed. Choose another file.",
  RECEIPTS_NOT_CONFIGURED: "Receipts are not set up yet.",
  RECEIPT_NOT_FOUND: "This receipt is no longer attached.",
};

export function receiptErrorMessage(error: unknown): string {
  if (!isApiError(error)) return "Something went wrong. Try again.";
  if (error.status === 413) return `A receipt can be at most ${MAX_RECEIPT_MB} MB.`;
  return CODE_MESSAGES[error.code] ?? error.message;
}

/** A link comes from an API response: only `https`, `blob` (mock) or a local `http` host opens. */
export function isSafeReceiptUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol === "https:" || url.protocol === "blob:") return true;
  // The same local and test hosts the upload accepts.
  return (
    url.protocol === "http:" &&
    (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
      url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".test"))
  );
}
