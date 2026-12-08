import { HttpResponse, http } from "msw";
import {
  OFFICE_ERROR_CODES as CODES,
  CreateOfficeRequisitionRequestSchema,
  ListOfficeRequisitionsQuerySchema,
  OfficeRequisitionRouteParamsSchema,
  TransitionOfficeRequisitionRequestSchema,
  UpdateOfficeRequisitionAmountRequestSchema,
  isValidRequisitionTransition,
  resolveRequisitionActionTarget,
  type OfficeRequisitionDto,
  type OfficeWalletTransactionDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import {
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveActor,
  resolveOffice,
  searchParams,
} from "../office-state";

const OFFICE_BASE = "*/api/v1/offices/:officeId";

export const officeRequisitionHandlers = [
  http.get(`${OFFICE_BASE}/requisitions`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeRequisitionsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { status, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.requisitions];
    if (status) items = items.filter((r) => r.status === status);
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (r) =>
          r.requisitionNo.toLowerCase().includes(q) ||
          r.purpose.toLowerCase().includes(q) ||
          r.requestedByName.toLowerCase().includes(q)
      );
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.post(`${OFFICE_BASE}/requisitions`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeRequisitionRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;

    let fileLabel: string | null = null;
    if (parsedBody.data.fileId) {
      const file = state.files.find(
        (f) => f.id.toLowerCase() === parsedBody.data.fileId!.toLowerCase()
      );
      if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");
      fileLabel = file.fileCode;
    }

    const actor = resolveActor(request, state);
    const now = nowIso();
    const created: OfficeRequisitionDto = {
      id: newUuidV7(),
      officeId: state.officeId,
      requisitionNo: `REQ-${String(state.seq.req++).padStart(3, "0")}`,
      requestedByUserId: actor.userId,
      requestedByName: actor.name,
      fileId: parsedBody.data.fileId ?? null,
      fileLabel,
      purpose: parsedBody.data.purpose,
      currency: state.currency,
      amountMinor: parsedBody.data.amountMinor,
      status: "pending",
      decidedBy: null,
      decidedByName: null,
      decidedAt: null,
      rejectionReason: null,
      fields: parsedBody.data.fields ?? {},
      requestedAt: now,
      disbursedAt: null,
      updatedAt: now,
    };

    state.requisitions.unshift(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch(`${OFFICE_BASE}/requisitions/:requisitionId/amount`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeRequisitionRouteParamsSchema.safeParse({
      officeId: params.officeId,
      requisitionId: params.requisitionId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const req = resolved.state.requisitions.find(
      (r) => r.id.toLowerCase() === parsedParams.data.requisitionId.toLowerCase()
    );
    if (!req) return errorResponse(404, CODES.requisitionNotFound, "Requisition not found");
    if (req.status === "disbursed" || req.status === "rejected") {
      return errorResponse(409, CODES.requisitionInvalidTransition, "Terminal requisitions cannot be edited");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeRequisitionAmountRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    req.amountMinor = parsedBody.data.amountMinor;
    req.updatedAt = nowIso();
    notifyMockDbChanged();
    return HttpResponse.json(req);
  }),

  http.post(`${OFFICE_BASE}/requisitions/:requisitionId/transition`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeRequisitionRouteParamsSchema.safeParse({
      officeId: params.officeId,
      requisitionId: params.requisitionId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const req = resolved.state.requisitions.find(
      (r) => r.id.toLowerCase() === parsedParams.data.requisitionId.toLowerCase()
    );
    if (!req) return errorResponse(404, CODES.requisitionNotFound, "Requisition not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = TransitionOfficeRequisitionRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const targetStatus = resolveRequisitionActionTarget(parsedBody.data.action);
    if (!isValidRequisitionTransition(req.status, targetStatus)) {
      return errorResponse(
        409,
        CODES.requisitionInvalidTransition,
        `Cannot transition requisition from "${req.status}" to "${targetStatus}"`
      );
    }

    const { state } = resolved;
    const actor = resolveActor(request, state);
    if (
      parsedBody.data.action === "approve" &&
      actor.userId.toLowerCase() === req.requestedByUserId.toLowerCase()
    ) {
      return errorResponse(403, "FORBIDDEN", "Requesters cannot approve their own requisition");
    }

    const now = nowIso();
    let ledgerTransaction: OfficeWalletTransactionDto | null = null;

    if (parsedBody.data.action === "disburse") {
      const wallet = state.wallets.find(
        (w) => w.userId.toLowerCase() === req.requestedByUserId.toLowerCase()
      );
      if (!wallet) return errorResponse(404, CODES.walletNotFound, "Staff wallet not found");
      if (req.currency !== wallet.currency) {
        return errorResponse(422, CODES.validationError, "Request validation failed", [
          {
            field: "currency",
            message: `Requisition currency (${req.currency}) does not match wallet currency (${wallet.currency})`,
          },
        ]);
      }
      wallet.balanceMinor += req.amountMinor;
      wallet.updatedAt = now;
      const staff = state.staffs.find(
        (s) => s.userId.toLowerCase() === wallet.userId.toLowerCase()
      );
      if (staff) {
        staff.walletBalanceMinor = wallet.balanceMinor;
        staff.updatedAt = now;
      }

      ledgerTransaction = {
        id: newUuidV7(),
        officeId: state.officeId,
        walletId: wallet.id,
        userId: wallet.userId,
        type: "credit",
        currency: req.currency,
        amountMinor: req.amountMinor,
        balanceAfterMinor: wallet.balanceMinor,
        description: `Disbursed ${req.requisitionNo}: ${req.purpose}`,
        referenceType: "requisition",
        referenceId: req.id,
        occurredAt: now,
      };
      state.transactions.unshift(ledgerTransaction);
      req.disbursedAt = now;
    } else {
      req.decidedBy = actor.userId;
      req.decidedByName = actor.name;
      req.decidedAt = now;
      req.rejectionReason =
        parsedBody.data.action === "reject" ? parsedBody.data.rejectionReason!.trim() : null;
    }

    req.status = targetStatus;
    req.updatedAt = now;
    notifyMockDbChanged();
    return HttpResponse.json({ requisition: req, ledgerTransaction });
  }),
];
