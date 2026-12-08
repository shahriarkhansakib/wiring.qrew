import { HttpResponse, http } from "msw";
import {
  ArchiveOfficeExpenseRequestSchema,
  OFFICE_ERROR_CODES as CODES,
  CreateOfficeExpenseRequestSchema,
  ListOfficeExpensesQuerySchema,
  ListOfficeWalletTransactionsQuerySchema,
  ListOfficeWalletsQuerySchema,
  OfficeExpenseRouteParamsSchema,
  OfficeWalletRouteParamsSchema,
  type OfficeExpenseDto,
  type OfficeWalletDto,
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

function syncStaffBalance(
  staffs: { userId: string; walletBalanceMinor: number; updatedAt: string }[],
  userId: string,
  balanceMinor: number,
  updatedAt: string
) {
  const staff = staffs.find((s) => s.userId.toLowerCase() === userId.toLowerCase());
  if (staff) {
    staff.walletBalanceMinor = balanceMinor;
    staff.updatedAt = updatedAt;
  }
}

export const officeFinancialHandlers = [

  http.get(`${OFFICE_BASE}/expenses`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeExpensesQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { lifecycleStatus, fileId, spentByUserId, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.expenses];
    if (lifecycleStatus) items = items.filter((e) => e.lifecycleStatus === lifecycleStatus);
    if (fileId) items = items.filter((e) => e.fileId?.toLowerCase() === fileId.toLowerCase());
    if (spentByUserId) {
      items = items.filter((e) => e.spentByUserId.toLowerCase() === spentByUserId.toLowerCase());
    }
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (e) =>
          e.recordNo.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q) ||
          e.spentByName.toLowerCase().includes(q)
      );
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.post(`${OFFICE_BASE}/expenses`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateOfficeExpenseRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    let file = null;
    if (parsedBody.data.fileId) {
      file = state.files.find((f) => f.id.toLowerCase() === parsedBody.data.fileId!.toLowerCase());
      if (!file) return errorResponse(404, CODES.fileNotFound, "Office file not found");
      if (state.currency !== file.currency) {
        return errorResponse(422, CODES.validationError, "Request validation failed", [
          {
            field: "currency",
            message: `Office currency (${state.currency}) does not match file currency (${file.currency})`,
          },
        ]);
      }
    }

    const actor = resolveActor(request, state);
    const wallet: OfficeWalletDto | undefined =
      state.wallets.find((w) => w.userId.toLowerCase() === actor.userId.toLowerCase()) ??
      state.wallets[0];
    if (!wallet) return errorResponse(404, CODES.walletNotFound, "Staff wallet not found");
    if (state.currency !== wallet.currency) {
      return errorResponse(422, CODES.validationError, "Request validation failed", [
        {
          field: "currency",
          message: `Office currency (${state.currency}) does not match wallet currency (${wallet.currency})`,
        },
      ]);
    }

    const now = nowIso();
    wallet.balanceMinor -= parsedBody.data.amountMinor;
    wallet.updatedAt = now;
    syncStaffBalance(state.staffs, wallet.userId, wallet.balanceMinor, now);

    const expense: OfficeExpenseDto = {
      id: newUuidV7(),
      officeId: state.officeId,
      recordNo: `EXP-${String(state.seq.exp++).padStart(3, "0")}`,
      spentByUserId: wallet.userId,
      spentByName: wallet.staffName,
      fileId: file?.id ?? null,
      fileLabel: file?.fileCode ?? null,
      currency: state.currency,
      amountMinor: parsedBody.data.amountMinor,
      description: parsedBody.data.description,
      lifecycleStatus: "active",
      fields: parsedBody.data.fields ?? {},
      spentAt: parsedBody.data.spentAt ?? now,
      createdAt: now,
    };
    state.expenses.unshift(expense);

    if (file) {
      file.totalExpensesMinor += parsedBody.data.amountMinor;
      file.updatedAt = now;
    }

    state.transactions.unshift({
      id: newUuidV7(),
      officeId: state.officeId,
      walletId: wallet.id,
      userId: wallet.userId,
      type: "debit",
      currency: expense.currency,
      amountMinor: expense.amountMinor,
      balanceAfterMinor: wallet.balanceMinor,
      description: `Expense ${expense.recordNo}: ${expense.description}`,
      referenceType: "expense",
      referenceId: expense.id,
      occurredAt: now,
    });

    notifyMockDbChanged();
    return HttpResponse.json(expense, { status: 201 });
  }),

  http.post(`${OFFICE_BASE}/expenses/:expenseId/archive`, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeExpenseRouteParamsSchema.safeParse({
      officeId: params.officeId,
      expenseId: params.expenseId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const expense = resolved.state.expenses.find(
      (e) => e.id.toLowerCase() === parsedParams.data.expenseId.toLowerCase()
    );
    if (!expense) return errorResponse(404, CODES.expenseNotFound, "Expense not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ArchiveOfficeExpenseRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const nextStatus = parsedBody.data.archived ? "archived" : "active";
    if (expense.lifecycleStatus !== nextStatus && nextStatus === "archived") {
      const now = nowIso();
      const wallet = resolved.state.wallets.find(
        (w) => w.userId.toLowerCase() === expense.spentByUserId.toLowerCase()
      );
      if (wallet) {
        wallet.balanceMinor += expense.amountMinor;
        wallet.updatedAt = now;
        syncStaffBalance(resolved.state.staffs, wallet.userId, wallet.balanceMinor, now);
        resolved.state.transactions.unshift({
          id: newUuidV7(),
          officeId: resolved.state.officeId,
          walletId: wallet.id,
          userId: wallet.userId,
          type: "credit",
          currency: expense.currency,
          amountMinor: expense.amountMinor,
          balanceAfterMinor: wallet.balanceMinor,
          description: `Reversal for archived expense ${expense.recordNo}`,
          referenceType: "expense_reversal",
          referenceId: expense.id,
          occurredAt: now,
        });
      }
      if (expense.fileId) {
        const file = resolved.state.files.find(
          (f) => f.id.toLowerCase() === expense.fileId!.toLowerCase()
        );
        if (file) {
          file.totalExpensesMinor = Math.max(0, file.totalExpensesMinor - expense.amountMinor);
          file.updatedAt = now;
        }
      }
    }

    expense.lifecycleStatus = nextStatus;
    notifyMockDbChanged();
    return HttpResponse.json(expense);
  }),

  http.get(`${OFFICE_BASE}/wallets`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListOfficeWalletsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { staffStatus, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty ? [] : [...resolved.state.wallets];
    if (staffStatus) items = items.filter((w) => w.staffStatus === staffStatus);
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(
        (w) => w.staffName.toLowerCase().includes(q) || w.staffEmail.toLowerCase().includes(q)
      );
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.get(`${OFFICE_BASE}/wallets/:walletId/transactions`, ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const parsedParams = OfficeWalletRouteParamsSchema.safeParse({
      officeId: params.officeId,
      walletId: params.walletId,
    });
    if (!parsedParams.success) return validationErrorResponse(parsedParams.error);

    const wallet = resolved.state.wallets.find(
      (w) => w.id.toLowerCase() === parsedParams.data.walletId.toLowerCase()
    );
    if (!wallet) return errorResponse(404, CODES.walletNotFound, "Staff wallet not found");

    const parsedQuery = ListOfficeWalletTransactionsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { type, search, page, pageSize } = parsedQuery.data;
    let items = currentMockControls().empty
      ? []
      : resolved.state.transactions.filter(
          (t) => t.walletId.toLowerCase() === wallet.id.toLowerCase()
        );
    if (type) items = items.filter((t) => t.type === type);
    if (search) {
      const q = search.toLowerCase();
      items = items.filter((t) => t.description.toLowerCase().includes(q));
    }
    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),
];
