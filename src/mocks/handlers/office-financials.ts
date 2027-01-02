import { HttpResponse, http } from "msw";
import {
  AdjustWalletRequestSchema,
  CreateWalletRequestSchema,
  ListFilesQuerySchema,
  ListWalletsQuerySchema,
  PaginationQuerySchema,
  SettleWalletRequestSchema,
  type FileDto,
  type WalletDto,
} from "@/contracts";
import { notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import {
  buildIdempotencyHash,
  matchIdempotencyEntry,
  parseOptionalIdempotencyKey,
  recordIdempotencyEntry,
} from "../idempotency";
import { currentMockControls } from "../inject";
import { applyMoneyListQuery } from "../money-list";
import { visibleMoney } from "../money-visibility";
import { officeExpenseHandlers } from "../office-expenses-handlers";
import {
  parseUuidParam,
  postWalletEntry,
  resolveTenantOfficeState,
} from "../office-financials-helpers";
import {
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveActor,
  searchParams,
} from "../office-state";

const BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";

export const officeFinancialHandlers = [
  http.post(`${BASE}/wallets`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateWalletRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const staff = state.staffs.find(
      (s) => s.userId.toLowerCase() === parsedBody.data.ownerMembershipId.toLowerCase()
    );
    const existing = state.wallets.find(
      (w) =>
        w.ownerMembershipId.toLowerCase() === parsedBody.data.ownerMembershipId.toLowerCase()
    );
    if (existing) {
      return errorResponse(409, "WALLET_EXISTS", "This member already has a wallet in this office");
    }

    const wallet: WalletDto = {
      id: newUuidV7(),
      ownerMembershipId: parsedBody.data.ownerMembershipId,
      name: parsedBody.data.name ?? staff?.name ?? "Staff Wallet",
      balanceMinor: 0,
      createdAt: nowIso(),
    };
    state.wallets.unshift(wallet);
    notifyMockDbChanged();
    return HttpResponse.json(wallet, { status: 201 });
  }),

  http.get(`${BASE}/wallets`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListWalletsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const visible = currentMockControls().empty ? [] : visibleMoney(request, resolved).wallets();
    const items = applyMoneyListQuery(visible, parsedQuery.data, {
      amount: (w) => w.balanceMinor,
      searchIn: (w) => [w.name],
      sortBy: { name: (w) => w.name, balance: (w) => w.balanceMinor },
    });
    return HttpResponse.json(paginate(items, parsedQuery.data));
  }),

  http.get(`${BASE}/wallets/:walletId`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.walletId, "walletId");
    if ("response" in parsedId) return parsedId.response;

    const wallet = visibleMoney(request, resolved).wallets().find(
      (w) => w.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");
    return HttpResponse.json(wallet);
  }),

  http.get(`${BASE}/wallets/:walletId/statement`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.walletId, "walletId");
    if ("response" in parsedId) return parsedId.response;

    const wallet = visibleMoney(request, resolved).wallets().find(
      (w) => w.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");

    const parsedQuery = PaginationQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const items = currentMockControls().empty
      ? []
      : resolved.state.transactions.filter(
          (t) => t.walletId.toLowerCase() === wallet.id.toLowerCase()
        );
    return HttpResponse.json({
      ...paginate(items, parsedQuery.data),
      balanceMinor: wallet.balanceMinor,
    });
  }),

  http.post(`${BASE}/wallets/:walletId/settlements`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.walletId, "walletId");
    if ("response" in parsedId) return parsedId.response;

    const wallet = visibleMoney(request, resolved).wallets().find(
      (w) => w.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = SettleWalletRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const requestHash = buildIdempotencyHash("wallets.settle", {
      walletId: wallet.id.toLowerCase(),
      body: parsedBody.data,
    });
    const replay = matchIdempotencyEntry(resolved.state, parsedKey.key, requestHash);
    if (replay) return replay;

    const actor = resolveActor(request, resolved.state);
    const signedAmount =
      parsedBody.data.kind === "return"
        ? -parsedBody.data.amountMinor
        : parsedBody.data.amountMinor;

    const now = nowIso();
    const txn = postWalletEntry(resolved.state, wallet, {
      kind: parsedBody.data.kind,
      amountMinor: signedAmount,
      note: parsedBody.data.note ?? null,
      performedBy: actor.userId,
      createdAt: now,
    });
    recordIdempotencyEntry(resolved.state, parsedKey.key, requestHash, 201, txn, now);
    notifyMockDbChanged();
    return HttpResponse.json(txn, { status: 201 });
  }),

  http.post(`${BASE}/wallets/:walletId/adjustments`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.walletId, "walletId");
    if ("response" in parsedId) return parsedId.response;

    const wallet = visibleMoney(request, resolved).wallets().find(
      (w) => w.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = AdjustWalletRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const requestHash = buildIdempotencyHash("wallets.adjust", {
      walletId: wallet.id.toLowerCase(),
      body: parsedBody.data,
    });
    const replay = matchIdempotencyEntry(resolved.state, parsedKey.key, requestHash);
    if (replay) return replay;

    const actor = resolveActor(request, resolved.state);
    const now = nowIso();
    const txn = postWalletEntry(resolved.state, wallet, {
      kind: "adjustment",
      amountMinor: parsedBody.data.amountMinor,
      reason: parsedBody.data.reason,
      performedBy: actor.userId,
      createdAt: now,
    });
    recordIdempotencyEntry(resolved.state, parsedKey.key, requestHash, 201, txn, now);
    notifyMockDbChanged();
    return HttpResponse.json(txn, { status: 201 });
  }),

  ...officeExpenseHandlers,

  http.get(`${BASE}/files`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListFilesQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { search, clientId, page, pageSize } = parsedQuery.data;
    let files = currentMockControls().empty
      ? []
      : resolved.state.files.filter((f) => f.lifecycleStatus === "active");
    if (clientId) {
      files = files.filter((f) => f.clientId?.toLowerCase() === clientId.toLowerCase());
    }
    if (search) {
      const q = search.toLowerCase();
      files = files.filter(
        (f) => f.fileCode.toLowerCase().includes(q) || f.title.toLowerCase().includes(q)
      );
    }

    const mapped: FileDto[] = files.map((f, index) => ({
      id: f.id,
      tenantId: resolved.tenantId,
      officeId: resolved.officeRecord.id,
      number: index + 1,
      displayNumber: f.fileCode,
      title: f.title,
      clientId: f.clientId,
      clientName: f.clientName,
      stageId: newUuidV7(),
      stageName: f.stageLabel,
      lifecycle: f.isTerminalStage ? "completed" : "open",
      fields: f.fields,
      createdBy: null,
      completedAt: f.isTerminalStage ? f.updatedAt : null,
      cancelledAt: null,
      archivedAt: f.archivedAt,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
    }));

    return HttpResponse.json(paginate(mapped, { page, pageSize }));
  }),
];
