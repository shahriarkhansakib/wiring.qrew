import { HttpResponse, http } from "msw";
import {
  ConfirmReceiptRequestSchema,
  CreateReceiptUploadRequestSchema,
  MAX_EXPENSE_RECEIPTS,
  MAX_RECEIPT_BYTES,
  ReceiptContentTypeSchema,
  type ExpenseDto,
  type ReceiptDto,
} from "@/contracts";
import { can } from "@/lib/access";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import {
  detectContentType,
  getReceiptState,
  MOCK_PRIVATE_SEGMENT,
  parseUploadKey,
  RECEIPT_URL_TTL_MS,
  uploadKey,
  uploadKeyPrefix,
  type MockReceipt,
} from "../expense-receipts-state";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { visibleMoney } from "../money-visibility";
import { parseUuidParam, resolveTenantOfficeState } from "../office-financials-helpers";
import { nowIso, parseJsonBody, resolveActor } from "../office-state";
import { buildAccessSnapshot } from "./access";

const RECEIPTS = "*/api/v1/tenants/:tenantId/offices/:officeId/expenses/:expenseId/receipts";
const STORAGE = `*/${MOCK_PRIVATE_SEGMENT}/*`;

const READ = ["office.expense.read", "office.expense.receipt.read"];
const UPLOAD = ["office.expense.receipt.upload"];
const DELETE = ["office.expense.receipt.delete"];

const LIMIT_REACHED = () =>
  errorResponse(
    409,
    "RECEIPT_LIMIT_REACHED",
    `An expense can have at most ${MAX_EXPENSE_RECEIPTS} receipts`
  );
const TOO_LARGE = () => errorResponse(413, "PAYLOAD_TOO_LARGE", "A receipt can be at most 10 MB");
const ALREADY_ADDED = () =>
  errorResponse(409, "RECEIPT_ALREADY_ADDED", "This upload is already attached");
const NOT_FOUND = () => errorResponse(404, "RECEIPT_NOT_FOUND", "Receipt not found");

interface Context {
  readonly tenantId: string;
  readonly officeId: string;
  readonly expense: ExpenseDto;
  readonly actorId: string;
}

/** Qrew's order: permission, storage configured, then the expense (and, for writes, its status). */
function resolve(
  params: Record<string, unknown>,
  request: Request,
  permissions: readonly string[],
  { write }: { write: boolean }
): { ctx: Context } | { response: Response } {
  const resolved = resolveTenantOfficeState(params);
  if ("response" in resolved) return resolved;
  const officeId = resolved.officeRecord.id;
  const snapshot = buildAccessSnapshot(getMockDb());
  const scope = { type: "office" as const, tenantId: resolved.tenantId, officeId };
  const missing = permissions.find((key) => !can(snapshot, key, scope).allowed);
  if (missing) {
    return { response: errorResponse(403, "FORBIDDEN", `You need the ${missing} permission`) };
  }
  if (currentMockControls().receiptsOff) {
    return {
      response: errorResponse(503, "RECEIPTS_NOT_CONFIGURED", "Receipt storage is not configured"),
    };
  }
  const parsedId = parseUuidParam(params.expenseId, "expenseId");
  if (parsedId.response) return { response: parsedId.response };
  const expense = visibleMoney(request, resolved).expenses().find(
    (e) => e.id.toLowerCase() === parsedId.id.toLowerCase()
  );
  if (!expense) return { response: errorResponse(404, "EXPENSE_NOT_FOUND", "Expense not found") };
  if (write && expense.status === "voided") {
    return {
      response: errorResponse(
        409,
        "EXPENSE_VOIDED",
        "The receipts of a voided expense cannot be changed"
      ),
    };
  }
  const actorId = resolveActor(request, resolved.state).userId;
  return { ctx: { tenantId: resolved.tenantId, officeId, expense, actorId } };
}

function receiptsOf(expenseId: string): MockReceipt[] {
  return getReceiptState(getMockDb()).receipts.filter((r) => r.expenseId === expenseId);
}

function toDto(stored: MockReceipt): ReceiptDto {
  const { id, expenseId, contentType, bytes, uploadedBy, createdAt } = stored;
  return { id, expenseId, contentType, bytes, uploadedBy, createdAt };
}

export const expenseReceiptHandlers = [
  http.post(`${RECEIPTS}/upload-url`, async ({ params, request }) => {
    const found = resolve(params, request, UPLOAD, { write: true });
    if ("response" in found) return found.response;
    const { tenantId, officeId, expense } = found.ctx;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = CreateReceiptUploadRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const contentType = ReceiptContentTypeSchema.safeParse(parsed.data.contentType);
    if (!contentType.success) {
      return errorResponse(
        415,
        "RECEIPT_TYPE_UNSUPPORTED",
        "A receipt is a JPEG, PNG or WebP image, or a PDF"
      );
    }
    if (parsed.data.bytes > MAX_RECEIPT_BYTES) return TOO_LARGE();
    if (receiptsOf(expense.id).length >= MAX_EXPENSE_RECEIPTS) return LIMIT_REACHED();

    const prefix = uploadKeyPrefix(tenantId, officeId, expense.id);
    const storageKey = uploadKey(prefix, uuidV7(), contentType.data);
    const expiresAt = Date.now() + RECEIPT_URL_TTL_MS;
    getReceiptState(getMockDb()).uploads.set(storageKey, {
      contentType: contentType.data,
      bytes: parsed.data.bytes,
      expiresAt,
      data: null,
    });
    return HttpResponse.json({
      uploadUrl: `${new URL(request.url).origin}/${MOCK_PRIVATE_SEGMENT}/${storageKey}`,
      storageKey,
      expiresAt: new Date(expiresAt).toISOString(),
    });
  }),

  http.post(RECEIPTS, async ({ params, request }) => {
    const found = resolve(params, request, UPLOAD, { write: true });
    if ("response" in found) return found.response;
    const { tenantId, officeId, expense, actorId } = found.ctx;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = ConfirmReceiptRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error);

    const { storageKey } = parsed.data;
    const key = parseUploadKey(storageKey, uploadKeyPrefix(tenantId, officeId, expense.id));
    if (!key) {
      return errorResponse(
        422,
        "RECEIPT_KEY_INVALID",
        "The storage key was not issued for this expense"
      );
    }
    const state = getReceiptState(getMockDb());
    if (state.confirmed.has(storageKey)) return ALREADY_ADDED();
    const upload = state.uploads.get(storageKey);
    if (!upload?.data) {
      return errorResponse(422, "RECEIPT_NOT_UPLOADED", "Upload the file before confirming it");
    }
    if (upload.data.byteLength > MAX_RECEIPT_BYTES) return TOO_LARGE();
    if (upload.data.byteLength === 0 || detectContentType(upload.data) !== key.contentType) {
      return errorResponse(
        422,
        "RECEIPT_CONTENT_MISMATCH",
        "The file is not of the type it was uploaded as"
      );
    }
    if (receiptsOf(expense.id).length >= MAX_EXPENSE_RECEIPTS) return LIMIT_REACHED();

    const receipt: MockReceipt = {
      id: key.id,
      expenseId: expense.id,
      contentType: key.contentType,
      bytes: upload.data.byteLength,
      uploadedBy: actorId,
      createdAt: nowIso(),
      data: upload.data,
    };
    state.receipts.push(receipt);
    state.uploads.delete(storageKey);
    state.confirmed.add(storageKey);
    notifyMockDbChanged();
    return HttpResponse.json(toDto(receipt), { status: 201 });
  }),

  http.get(RECEIPTS, ({ params, request }) => {
    const found = resolve(params, request, READ, { write: false });
    if ("response" in found) return found.response;
    const items = currentMockControls().empty ? [] : receiptsOf(found.ctx.expense.id).map(toDto);
    return HttpResponse.json({ items });
  }),

  http.get(`${RECEIPTS}/:receiptId/link`, ({ params, request }) => {
    const found = resolve(params, request, READ, { write: false });
    if ("response" in found) return found.response;
    const receipt = receiptsOf(found.ctx.expense.id).find((r) => r.id === params.receiptId);
    if (!receipt) return NOT_FOUND();
    // A blob: link, not a mock-storage one: the service worker does not answer page
    // navigations, which is what opening a receipt in a new tab is.
    const url = URL.createObjectURL(new Blob([receipt.data], { type: receipt.contentType }));
    const expiry = setTimeout(() => URL.revokeObjectURL(url), RECEIPT_URL_TTL_MS);
    (expiry as { unref?: () => void }).unref?.();
    return HttpResponse.json(
      { url, expiresAt: new Date(Date.now() + RECEIPT_URL_TTL_MS).toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    );
  }),

  http.delete(`${RECEIPTS}/:receiptId`, ({ params, request }) => {
    const found = resolve(params, request, DELETE, { write: true });
    if ("response" in found) return found.response;
    const state = getReceiptState(getMockDb());
    const index = state.receipts.findIndex(
      (r) => r.expenseId === found.ctx.expense.id && r.id === params.receiptId
    );
    if (index < 0) return NOT_FOUND();
    state.receipts.splice(index, 1);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),

  // The private "R2" side: not part of `/api/v1`.
  http.put(STORAGE, async ({ request }) => {
    const key = new URL(request.url).pathname.split(`/${MOCK_PRIVATE_SEGMENT}/`)[1] ?? "";
    const upload = getReceiptState(getMockDb()).uploads.get(decodeURIComponent(key));
    if (!upload) return new HttpResponse("Not found", { status: 404 });
    const sameType = request.headers.get("content-type") === upload.contentType;
    const data = await request.arrayBuffer();
    // R2 rejects a signed URL that is expired or used with another type or size.
    if (Date.now() > upload.expiresAt || !sameType || data.byteLength !== upload.bytes) {
      return new HttpResponse("Forbidden", { status: 403 });
    }
    upload.data = data;
    return new HttpResponse(null, { status: 200 });
  }),
];
