import { HttpResponse, http } from "msw";
import {
  ApproveRequisitionRequestSchema,
  CreateRequisitionRequestSchema,
  ListRequisitionsQuerySchema,
  RejectRequisitionRequestSchema,
  UuidV7Schema,
  type RequisitionDto,
  type WalletDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import {
  buildIdempotencyHash,
  matchIdempotencyEntry,
  parseOptionalIdempotencyKey,
  recordIdempotencyEntry,
} from "../idempotency";
import { currentMockControls } from "../inject";
import { resolveTenantAndOffice } from "../office-role-mappers";
import {
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveActor,
  resolveOffice,
  searchParams,
} from "../office-state";
import { applyMoneyListQuery, walletNameOf } from "../money-list";
import { flagRequisition, getWalletsControls, visibleMoney } from "../money-visibility";
import { ensureOwnWallet, postWalletEntry } from "../office-financials-helpers";

const BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";

function resolveState(params: Record<string, unknown>) {
  const db = getMockDb();
  const resolved = resolveTenantAndOffice(db, params);
  if ("response" in resolved) return resolved;
  const officeResolved = resolveOffice(db, { officeId: resolved.officeRecord.id });
  if ("response" in officeResolved) return officeResolved;
  return { ...resolved, state: officeResolved.state };
}

function controlsOf(resolved: { tenantId: string; officeRecord: { id: string } }) {
  return getWalletsControls(getMockDb(), resolved.tenantId, resolved.officeRecord.id);
}

function parseRequisitionId(raw: unknown) {
  const parsed = UuidV7Schema.safeParse(raw);
  if (!parsed.success) {
    return {
      response: errorResponse(422, "VALIDATION_ERROR", "Invalid requisitionId", [
        { field: "requisitionId", message: "Expected a UUIDv7 requisitionId" },
      ]),
    };
  }
  return { id: parsed.data };
}

export const officeRequisitionHandlers = [
  http.get(`${BASE}/requisitions`, ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListRequisitionsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { walletId, fileId, status, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : visibleMoney(request, resolved).requisitions();
    if (walletId) items = items.filter((r) => r.walletId.toLowerCase() === walletId.toLowerCase());
    if (fileId) items = items.filter((r) => r.fileId?.toLowerCase() === fileId.toLowerCase());
    if (status) items = items.filter((r) => r.status === status);

    items = applyMoneyListQuery(items, parsedQuery.data, {
      amount: (r) => r.requestedAmountMinor,
      searchIn: (r) => [r.number, r.purpose, walletNameOf(resolved.state, r.walletId)],
      sortBy: {
        number: (r) => r.number,
        amount: (r) => r.requestedAmountMinor,
        status: (r) => r.status,
      },
    });

    const controls = controlsOf(resolved);
    return HttpResponse.json(
      paginate(
        items.map((r) => flagRequisition(r, controls)),
        { page, pageSize }
      )
    );
  }),

  http.post(`${BASE}/requisitions`, async ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateRequisitionRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const requestHash = buildIdempotencyHash("requisitions.create", parsedBody.data);
    const replay = matchIdempotencyEntry(state, parsedKey.key, requestHash);
    if (replay) return replay;
    if (parsedBody.data.fileId) {
      const file = state.files.find(
        (f) => f.id.toLowerCase() === parsedBody.data.fileId!.toLowerCase()
      );
      if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File not found");
    }

    const actor = resolveActor(request, state);
    const now = nowIso();
    let wallet: WalletDto;
    if (parsedBody.data.walletId) {
      const found = visibleMoney(request, resolved).wallets().find(
        (w) => w.id.toLowerCase() === parsedBody.data.walletId!.toLowerCase()
      );
      if (!found) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");
      if (found.ownerMembershipId.toLowerCase() !== actor.userId.toLowerCase()) {
        return errorResponse(
          403,
          "NOT_WALLET_OWNER",
          "You can only request funds into your own wallet"
        );
      }
      wallet = found;
    } else {
      wallet = ensureOwnWallet(state, actor.userId, actor.name, now);
    }

    const created: RequisitionDto = {
      id: newUuidV7(),
      number: `REQ-${String(state.seq.req++).padStart(4, "0")}`,
      walletId: wallet.id,
      fileId: parsedBody.data.fileId ?? null,
      requestedBy: actor.userId,
      requestedAmountMinor: parsedBody.data.amountMinor,
      approvedAmountMinor: null,
      purpose: parsedBody.data.purpose,
      status: "pending",
      decisions: [],
      disbursedBy: null,
      disbursedAt: null,
      createdAt: now,
    };

    state.requisitions.unshift(created);
    recordIdempotencyEntry(state, parsedKey.key, requestHash, 201, created, now);
    notifyMockDbChanged();
    return HttpResponse.json(flagRequisition(created, controlsOf(resolved)), { status: 201 });
  }),

  http.post(`${BASE}/requisitions/:requisitionId/approve`, async ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseRequisitionId(params.requisitionId);
    if ("response" in parsedId) return parsedId.response;

    const req = resolved.state.requisitions.find(
      (r) => r.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!req) return errorResponse(404, "REQUISITION_NOT_FOUND", "Requisition not found");
    if (req.status !== "pending") {
      return errorResponse(
        409,
        "REQUISITION_STATE_CONFLICT",
        `Cannot approve a requisition in "${req.status}" status`
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ApproveRequisitionRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const actor = resolveActor(request, resolved.state);
    const now = nowIso();
    req.status = "approved";
    req.approvedAmountMinor = parsedBody.data.approvedAmountMinor ?? req.requestedAmountMinor;
    req.decisions.push({
      step: 1,
      decision: "approve",
      decidedBy: actor.userId,
      reason: parsedBody.data.note ?? null,
      createdAt: now,
    });

    notifyMockDbChanged();
    return HttpResponse.json(flagRequisition(req, controlsOf(resolved)));
  }),

  http.post(`${BASE}/requisitions/:requisitionId/reject`, async ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseRequisitionId(params.requisitionId);
    if ("response" in parsedId) return parsedId.response;

    const req = resolved.state.requisitions.find(
      (r) => r.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!req) return errorResponse(404, "REQUISITION_NOT_FOUND", "Requisition not found");
    if (req.status !== "pending" && req.status !== "approved") {
      return errorResponse(
        409,
        "REQUISITION_STATE_CONFLICT",
        `Cannot reject a requisition in "${req.status}" status`
      );
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = RejectRequisitionRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const actor = resolveActor(request, resolved.state);
    const now = nowIso();
    req.status = "rejected";
    req.decisions.push({
      step: 1,
      decision: "reject",
      decidedBy: actor.userId,
      reason: parsedBody.data.reason,
      createdAt: now,
    });

    notifyMockDbChanged();
    return HttpResponse.json(flagRequisition(req, controlsOf(resolved)));
  }),

  http.post(`${BASE}/requisitions/:requisitionId/disburse`, ({ params, request }) => {
    const resolved = resolveState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseRequisitionId(params.requisitionId);
    if ("response" in parsedId) return parsedId.response;

    const req = resolved.state.requisitions.find(
      (r) => r.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!req) return errorResponse(404, "REQUISITION_NOT_FOUND", "Requisition not found");
    if (req.status !== "approved") {
      return errorResponse(
        409,
        "REQUISITION_STATE_CONFLICT",
        `Cannot disburse a requisition in "${req.status}" status`
      );
    }

    const wallet = resolved.state.wallets.find(
      (w) => w.id.toLowerCase() === req.walletId.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");

    const actor = resolveActor(request, resolved.state);
    const now = nowIso();
    const amountMinor = req.approvedAmountMinor ?? req.requestedAmountMinor;
    postWalletEntry(resolved.state, wallet, {
      kind: "disbursement",
      amountMinor,
      requisitionId: req.id,
      note: `Disbursed ${req.number}: ${req.purpose}`,
      performedBy: actor.userId,
      createdAt: now,
    });

    req.status = "disbursed";
    req.disbursedBy = actor.userId;
    req.disbursedAt = now;

    notifyMockDbChanged();
    return HttpResponse.json(flagRequisition(req, controlsOf(resolved)));
  }),
];
