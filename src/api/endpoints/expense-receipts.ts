import {
  ReceiptDtoSchema,
  ReceiptLinkDtoSchema,
  ReceiptListDtoSchema,
  ReceiptUploadDtoSchema,
  type ConfirmReceiptRequest,
  type CreateReceiptUploadRequest,
  type ReceiptDto,
  type ReceiptLinkDto,
  type ReceiptListDto,
  type ReceiptUploadDto,
} from "@/contracts";
import { apiFetch, apiUploadPresigned } from "../client";

function receiptsBase(tenantId: string, officeId: string, expenseId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}/expenses/${encodeURIComponent(expenseId)}/receipts`;
}

/** Private receipt files on one expense (Qrew #114). */
export const expenseReceiptsApi = {
  /** POST .../expenses/{expenseId}/receipts/upload-url */
  requestUpload(
    tenantId: string,
    officeId: string,
    expenseId: string,
    body: CreateReceiptUploadRequest
  ): Promise<ReceiptUploadDto> {
    return apiFetch(`${receiptsBase(tenantId, officeId, expenseId)}/upload-url`, {
      method: "POST",
      body,
      schema: ReceiptUploadDtoSchema,
    });
  },

  /** The cross-origin PUT to the presigned URL; not a Qrew API call. */
  putFile(uploadUrl: string, file: Blob): Promise<void> {
    return apiUploadPresigned(uploadUrl, file, { "Content-Type": file.type });
  },

  /** POST .../expenses/{expenseId}/receipts */
  confirm(
    tenantId: string,
    officeId: string,
    expenseId: string,
    body: ConfirmReceiptRequest
  ): Promise<ReceiptDto> {
    return apiFetch(receiptsBase(tenantId, officeId, expenseId), {
      method: "POST",
      body,
      schema: ReceiptDtoSchema,
    });
  },

  /** GET .../expenses/{expenseId}/receipts */
  list(
    tenantId: string,
    officeId: string,
    expenseId: string,
    signal?: AbortSignal
  ): Promise<ReceiptListDto> {
    return apiFetch(receiptsBase(tenantId, officeId, expenseId), {
      schema: ReceiptListDtoSchema,
      signal,
    });
  },

  /** GET .../receipts/{receiptId}/link */
  link(
    tenantId: string,
    officeId: string,
    expenseId: string,
    receiptId: string
  ): Promise<ReceiptLinkDto> {
    return apiFetch(
      `${receiptsBase(tenantId, officeId, expenseId)}/${encodeURIComponent(receiptId)}/link`,
      { schema: ReceiptLinkDtoSchema }
    );
  },

  /** DELETE .../receipts/{receiptId} */
  delete(
    tenantId: string,
    officeId: string,
    expenseId: string,
    receiptId: string
  ): Promise<void> {
    return apiFetch(
      `${receiptsBase(tenantId, officeId, expenseId)}/${encodeURIComponent(receiptId)}`,
      { method: "DELETE", schema: null }
    );
  },
};
