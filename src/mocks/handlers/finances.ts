import { HttpResponse, http } from "msw";
import {
  AdjustLedgerRequestSchema,
  LedgerStatementQuerySchema,
  ListBalancesQuerySchema,
  ListPaymentsQuerySchema,
  RecordPaymentRequestSchema,
  VoidPaymentRequestSchema,
} from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";
import { getMockDb, notifyMockDbChanged } from "../db";
import { paymentMethodHandlers } from "../finances-payment-methods";
import {
  buildClientStatement,
  buildFinanceSummary,
  computeAllClientBalances,
  toEntryDto,
} from "../finances-ledger";
import {
  clientExistsInOffice,
  financeOfficeCurrency,
  formatMoneyReceiptNumber,
  getFinancesOfficeState,
  storedCurrency,
  todayDateString,
  toPaymentDto,
  type StoredLedgerEntry,
  type StoredPayment,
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
import { applyMoneyListQuery, clientNamesOf } from "../money-list";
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

    return HttpResponse.json(
      buildFinanceSummary(db, tenantId, officeId, state, currentMockControls().empty),
    );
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
    const { search, filter, sort, order, page, pageSize, currency } = parsedQuery.data;

    let items = currentMockControls().empty
      ? []
      : computeAllClientBalances(db, tenantId, officeId, state, currency);

    if (search) {
      const q = search.toLowerCase();
      items = items.filter((b) => b.clientName.toLowerCase().includes(q));
    }
    // Without a currency, a balance in any of them counts.
    const matches = (minor: number) =>
      filter === "owed" ? minor > 0 : filter === "credit" ? minor < 0 : minor !== 0;
    items = items.filter((b) =>
      currency ? matches(b.balanceMinor) : b.balances.some((x) => matches(x.balanceMinor)),
    );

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
    const { from, to, page, pageSize, currency } = parsedQuery.data;
    const statement = buildClientStatement(
      currentMockControls().empty ? [] : state.entries,
      parsedClient.id,
      { officeCurrency: financeOfficeCurrency(db, officeId), currency, from, to },
    );
    const paged = paginate(statement.items, { page, pageSize });

    return HttpResponse.json({
      ...statement,
      clientId: parsedClient.id,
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
    const { from, to, methodId, clientId, fileId, status, page, pageSize, currency } =
      parsedQuery.data;
    const officeCurrency = financeOfficeCurrency(db, officeId);

    let items = currentMockControls().empty
      ? []
      : state.payments.map((p) => toPaymentDto(p, officeCurrency));
    if (currency) items = items.filter((p) => p.currency === currency);
    if (from) items = items.filter((p) => p.paidOn >= from);
    if (to) items = items.filter((p) => p.paidOn <= to);
    if (methodId) items = items.filter((p) => p.methodId.toLowerCase() === methodId.toLowerCase());
    if (clientId) items = items.filter((p) => p.clientId.toLowerCase() === clientId.toLowerCase());
    if (fileId) items = items.filter((p) => p.fileId?.toLowerCase() === fileId.toLowerCase());
    if (status) items = items.filter((p) => p.status === status);

    const clientNames = clientNamesOf(db, tenantId, officeId);
    const clientName = (p: { clientId: string }) => clientNames.get(p.clientId.toLowerCase()) ?? "";
    items = applyMoneyListQuery(items, parsedQuery.data, {
      amount: (p) => p.amountMinor,
      searchIn: (p) => [p.number, p.reference, p.note, clientName(p)],
      sortBy: { paidOn: (p) => p.paidOn, amount: (p) => p.amountMinor, client: clientName },
    });

    const recorded = items.filter((p) => p.status === "recorded");
    const totals = [...new Set(recorded.map((p) => p.currency))].sort().map((code) => ({
      currency: code,
      totalMinor: recorded
        .filter((p) => p.currency === code)
        .reduce((sum, p) => sum + p.amountMinor, 0),
    }));

    const paged = paginate(items, { page, pageSize });
    return HttpResponse.json({
      ...paged,
      totalMinor: totals.find((x) => x.currency === (currency ?? officeCurrency))?.totalMinor ?? 0,
      totals,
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

    if (parsedBody.data.paidOn > todayDateString()) {
      return errorResponse(422, "VALIDATION_ERROR", "Payment date cannot be in the future", [
        {
          field: "paidOn",
          message: "The date cannot be in the future",
          code: "date_in_future",
        },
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
    const officeCurrency = financeOfficeCurrency(db, officeId);
    const currency = storedCurrency(parsedBody.data.currency, officeCurrency);
    const payment: StoredPayment = {
      id: uuidV7(),
      clientId: parsedClient.id,
      number: formatMoneyReceiptNumber(state.paymentSeq++),
      fileId: parsedBody.data.fileId ?? null,
      amountMinor: parsedBody.data.amountMinor,
      currency,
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
      currency,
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

    const entry = toEntryDto(state.entries, storedEntry, officeCurrency);
    const responseBody = { payment: toPaymentDto(payment, officeCurrency), entry };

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
      currency: payment.currency,
      occurredOn: todayDateString(),
      reason: parsedBody.data.reason,
      paymentId: payment.id,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: now,
    };
    state.entries.push(storedEntry);

    const officeCurrency = financeOfficeCurrency(db, officeId);
    const entry = toEntryDto(state.entries, storedEntry, officeCurrency);

    notifyMockDbChanged();
    return HttpResponse.json({ payment: toPaymentDto(payment, officeCurrency), entry });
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
    const officeCurrency = financeOfficeCurrency(db, officeId);
    const storedEntry: StoredLedgerEntry = {
      id: uuidV7(),
      clientId: parsedClient.id,
      kind: "adjustment",
      amountMinor: parsedBody.data.amountMinor,
      currency: storedCurrency(parsedBody.data.currency, officeCurrency),
      occurredOn,
      reason: parsedBody.data.reason,
      paymentId: null,
      sourceType: null,
      sourceId: null,
      createdBy: null,
      createdAt: now,
    };
    state.entries.push(storedEntry);
    const entry = toEntryDto(state.entries, storedEntry, officeCurrency);
    recordIdempotencyEntry(state, parsedKey.key, requestHash, 201, entry, now);
    notifyMockDbChanged();
    return HttpResponse.json(entry, { status: 201 });
  }),

  ...paymentMethodHandlers,
];
