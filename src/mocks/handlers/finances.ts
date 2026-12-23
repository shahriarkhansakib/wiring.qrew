import { HttpResponse, http } from "msw";
import {
  AdjustLedgerRequestSchema,
  DEFAULT_SUMMARY_TIMEZONE,
  LedgerStatementQuerySchema,
  ListBalancesQuerySchema,
  ListPaymentsQuerySchema,
  RecordPaymentRequestSchema,
  VoidPaymentRequestSchema,
  type PaymentDto,
} from "@/contracts";
import { todayIsoDateInTimeZone } from "@/lib/summary-format";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import { paymentMethodHandlers } from "../finances-payment-methods";
import {
  buildClientStatement,
  clientExistsInOffice,
  computeAllClientBalances,
  formatMoneyReceiptNumber,
  getFinancesOfficeState,
  todayDateString,
  type StoredLedgerEntry,
} from "../finances-state";
import { errorResponse, validationErrorResponse } from "../http";
import {
  buildIdempotencyHash,
  matchIdempotencyEntry,
  parseOptionalIdempotencyKey,
  recordIdempotencyEntry,
} from "../idempotency";
import { parseUuidParam } from "../office-financials-helpers";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { nowIso, paginate, parseJsonBody, searchParams } from "../office-state";

const FINANCES_BASE = "*/api/v1/tenants/:tenantId/offices/:officeId/finances";

export const financesHandlers = [
  http.get(`${FINANCES_BASE}/summary`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);

    if (currentMockControls().empty) {
      return HttpResponse.json({
        totalOwedMinor: 0,
        totalCreditMinor: 0,
        collectedThisMonthMinor: 0,
      });
    }

    const balances = computeAllClientBalances(db, tenantId, officeId, state);
    let totalOwedMinor = 0;
    let totalCreditMinor = 0;
    for (const b of balances) {
      if (b.balanceMinor > 0) totalOwedMinor += b.balanceMinor;
      if (b.balanceMinor < 0) totalCreditMinor += Math.abs(b.balanceMinor);
    }

    const monthPrefix = todayDateString().slice(0, 7);
    let collectedThisMonthMinor = 0;
    for (const p of state.payments) {
      if (p.status === "recorded" && p.paidOn.startsWith(monthPrefix)) {
        collectedThisMonthMinor += p.amountMinor;
      }
    }

    return HttpResponse.json({
      totalOwedMinor,
      totalCreditMinor,
      collectedThisMonthMinor,
    });
  }),

  http.get(`${FINANCES_BASE}/balances`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListBalancesQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const { search, filter, sort, order, page, pageSize } = parsedQuery.data;

    let items = currentMockControls().empty
      ? []
      : computeAllClientBalances(db, tenantId, officeId, state);

    if (search) {
      const q = search.toLowerCase();
      items = items.filter((b) => b.clientName.toLowerCase().includes(q));
    }
    if (filter === "owed") {
      items = items.filter((b) => b.balanceMinor > 0);
    } else if (filter === "credit") {
      items = items.filter((b) => b.balanceMinor < 0);
    }

    const effectiveOrder = order ?? (sort === "name" ? "asc" : "desc");
    items.sort((a, b) => {
      const cmp =
        sort === "name"
          ? a.clientName.localeCompare(b.clientName)
          : a.balanceMinor - b.balanceMinor;
      return effectiveOrder === "asc" ? cmp : -cmp;
    });

    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.get(`${FINANCES_BASE}/clients/:clientId/ledger`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedClient = parseUuidParam(params.clientId, "clientId");
    if ("response" in parsedClient) return parsedClient.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    if (!clientExistsInOffice(db, tenantId, officeId, parsedClient.id)) {
      return errorResponse(404, "CLIENT_NOT_FOUND", "Client not found");
    }

    const parsedQuery = LedgerStatementQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const state = getFinancesOfficeState(db, tenantId, officeId);
    const { from, to, page, pageSize } = parsedQuery.data;
    const statement = buildClientStatement(state.entries, parsedClient.id, from, to);

    const entries = currentMockControls().empty ? [] : statement.items;
    const paged = paginate(entries, { page, pageSize });

    return HttpResponse.json({
      clientId: parsedClient.id,
      openingBalanceMinor: currentMockControls().empty ? 0 : statement.openingBalanceMinor,
      closingBalanceMinor: currentMockControls().empty ? 0 : statement.closingBalanceMinor,
      balanceMinor: currentMockControls().empty ? 0 : statement.balanceMinor,
      availableCreditMinor: currentMockControls().empty ? 0 : statement.availableCreditMinor,
      items: paged.items,
      meta: paged.meta,
    });
  }),

  http.get(`${FINANCES_BASE}/payments`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListPaymentsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const { from, to, methodId, clientId, fileId, status, page, pageSize } = parsedQuery.data;

    let items = currentMockControls().empty ? [] : [...state.payments];
    if (from) items = items.filter((p) => p.paidOn >= from);
    if (to) items = items.filter((p) => p.paidOn <= to);
    if (methodId) items = items.filter((p) => p.methodId.toLowerCase() === methodId.toLowerCase());
    if (clientId) items = items.filter((p) => p.clientId.toLowerCase() === clientId.toLowerCase());
    if (fileId) items = items.filter((p) => p.fileId?.toLowerCase() === fileId.toLowerCase());
    if (status) items = items.filter((p) => p.status === status);

    items.sort((a, b) => {
      if (a.paidOn !== b.paidOn) return b.paidOn.localeCompare(a.paidOn);
      return b.createdAt.localeCompare(a.createdAt);
    });

    const totalMinor = items.reduce(
      (sum, p) => (p.status === "recorded" ? sum + p.amountMinor : sum),
      0
    );

    const paged = paginate(items, { page, pageSize });
    return HttpResponse.json({
      ...paged,
      totalMinor,
    });
  }),

  http.post(`${FINANCES_BASE}/clients/:clientId/payments`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedClient = parseUuidParam(params.clientId, "clientId");
    if ("response" in parsedClient) return parsedClient.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    if (!clientExistsInOffice(db, tenantId, officeId, parsedClient.id)) {
      return errorResponse(404, "CLIENT_NOT_FOUND", "Client not found");
    }

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = RecordPaymentRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getFinancesOfficeState(db, tenantId, officeId);
    const requestHash = buildIdempotencyHash("finances.recordPayment", {
      clientId: parsedClient.id.toLowerCase(),
      body: parsedBody.data,
    });
    const replay = matchIdempotencyEntry(state, parsedKey.key, requestHash);
    if (replay) return replay;

    const officeToday = todayIsoDateInTimeZone(DEFAULT_SUMMARY_TIMEZONE);
    if (parsedBody.data.paidOn > officeToday) {
      return errorResponse(422, "VALIDATION_ERROR", "Payment date cannot be in the future", [
        { field: "paidOn", message: "Payment date cannot be in the future" },
      ]);
    }

    const method = state.paymentMethods.find(
      (m) => m.id.toLowerCase() === parsedBody.data.methodId.toLowerCase()
    );
    if (!method) {
      return errorResponse(404, "PAYMENT_METHOD_NOT_FOUND", "Payment method not found");
    }
    if (method.status === "archived") {
      return errorResponse(422, "VALIDATION_ERROR", "Archived payment method cannot be used", [
        { field: "methodId", message: "This payment method is archived. Choose an active method." },
      ]);
    }

    const now = nowIso();
    const payment: PaymentDto = {
      id: uuidV7(),
      clientId: parsedClient.id,
      number: formatMoneyReceiptNumber(state.paymentSeq++),
      fileId: parsedBody.data.fileId ?? null,
      amountMinor: parsedBody.data.amountMinor,
      paidOn: parsedBody.data.paidOn,
      methodId: method.id,
      methodName: method.name,
      reference: parsedBody.data.reference ?? null,
      note: parsedBody.data.note ?? null,
      status: "recorded",
      recordedBy: null,
      createdAt: now,
      voidedAt: null,
      voidedBy: null,
      voidReason: null,
    };

    const storedEntry: StoredLedgerEntry = {
      id: uuidV7(),
      clientId: parsedClient.id,
      kind: "payment",
      amountMinor: -parsedBody.data.amountMinor,
      occurredOn: parsedBody.data.paidOn,
      reason: null,
      paymentId: payment.id,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: now,
    };

    state.payments.push(payment);
    state.entries.push(storedEntry);

    const statement = buildClientStatement(state.entries, parsedClient.id);
    const entryDto = statement.items.find((e) => e.id === storedEntry.id)!;
    const responseBody = { payment, entry: entryDto };

    recordIdempotencyEntry(state, parsedKey.key, requestHash, 201, responseBody, now);
    notifyMockDbChanged();
    return HttpResponse.json(responseBody, { status: 201 });
  }),

  http.post(`${FINANCES_BASE}/payments/:paymentId/void`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedPayment = parseUuidParam(params.paymentId, "paymentId");
    if ("response" in parsedPayment) return parsedPayment.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = VoidPaymentRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    const state = getFinancesOfficeState(db, tenantId, officeId);
    const payment = state.payments.find(
      (p) => p.id.toLowerCase() === parsedPayment.id.toLowerCase()
    );
    if (!payment) {
      return errorResponse(404, "PAYMENT_NOT_FOUND", "Payment not found");
    }
    if (payment.status === "voided") {
      return errorResponse(409, "PAYMENT_ALREADY_VOIDED", "Payment is already voided");
    }

    const now = nowIso();
    payment.status = "voided";
    payment.voidedAt = now;
    payment.voidReason = parsedBody.data.reason;

    const storedEntry: StoredLedgerEntry = {
      id: uuidV7(),
      clientId: payment.clientId,
      kind: "payment_reversal",
      amountMinor: payment.amountMinor,
      occurredOn: todayDateString(),
      reason: parsedBody.data.reason,
      paymentId: payment.id,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: now,
    };
    state.entries.push(storedEntry);

    const statement = buildClientStatement(state.entries, payment.clientId);
    const entryDto = statement.items.find((e) => e.id === storedEntry.id)!;

    notifyMockDbChanged();
    return HttpResponse.json({ payment, entry: entryDto });
  }),

  http.post(`${FINANCES_BASE}/clients/:clientId/adjustments`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const parsedClient = parseUuidParam(params.clientId, "clientId");
    if ("response" in parsedClient) return parsedClient.response;

    const { tenantId, officeRecord } = resolved;
    const officeId = officeRecord.id;
    if (!clientExistsInOffice(db, tenantId, officeId, parsedClient.id)) {
      return errorResponse(404, "CLIENT_NOT_FOUND", "Client not found");
    }

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AdjustLedgerRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const state = getFinancesOfficeState(db, tenantId, officeId);
    const requestHash = buildIdempotencyHash("finances.adjustLedger", { clientId: parsedClient.id.toLowerCase(), body: parsedBody.data });
    const replay = matchIdempotencyEntry(state, parsedKey.key, requestHash);
    if (replay) return replay;

    const today = todayDateString();
    const occurredOn = parsedBody.data.occurredOn ?? today;
    if (occurredOn > today) {
      return errorResponse(422, "VALIDATION_ERROR", "Statement date cannot be in the future", [{ field: "occurredOn", message: "Statement date cannot be in the future" }]);
    }

    const now = nowIso();
    const storedEntry: StoredLedgerEntry = {
      id: uuidV7(),
      clientId: parsedClient.id,
      kind: "adjustment",
      amountMinor: parsedBody.data.amountMinor,
      occurredOn,
      reason: parsedBody.data.reason,
      paymentId: null,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: now,
    };
    state.entries.push(storedEntry);
    const entryDto = buildClientStatement(state.entries, parsedClient.id).items.find((e) => e.id === storedEntry.id)!;
    recordIdempotencyEntry(state, parsedKey.key, requestHash, 201, entryDto, now);
    notifyMockDbChanged();
    return HttpResponse.json(entryDto, { status: 201 });
  }),

  ...paymentMethodHandlers,
];
