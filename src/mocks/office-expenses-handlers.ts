import { HttpResponse, http } from "msw";
import {
  CreateExpenseCategoryRequestSchema,
  CreateExpenseRequestSchema,
  ExpenseTotalsQuerySchema,
  ListExpensesQuerySchema,
  UpdateExpenseCategoryRequestSchema,
  VoidExpenseRequestSchema,
  type ExpenseCategoryDto,
  type ExpenseDto,
  type WalletDto,
} from "@/contracts";
import { formatDhakaDate } from "@/lib/summary-format";
import { getMockDb, notifyMockDbChanged } from "./db";
import { errorResponse, validationErrorResponse } from "./http";
import {
  buildIdempotencyHash,
  matchIdempotencyEntry,
  parseOptionalIdempotencyKey,
  recordIdempotencyEntry,
} from "./idempotency";
import { currentMockControls } from "./inject";
import { applyMoneyListQuery, clientNamesOf, walletNameOf } from "./money-list";
import { visibleMoney } from "./money-visibility";
import {
  ensureOwnWallet,
  parseUuidParam,
  postWalletEntry,
  resolveTenantOfficeState,
} from "./office-financials-helpers";
import {
  newUuidV7,
  nowIso,
  paginate,
  parseJsonBody,
  resolveActor,
  searchParams,
} from "./office-state";

const BASE = "*/api/v1/tenants/:tenantId/offices/:officeId";

function todayCalendarDate(): string {
  return formatDhakaDate(new Date().toISOString());
}

export const officeExpenseHandlers = [
  http.get(`${BASE}/expense-categories`, ({ params }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const items = currentMockControls().empty ? [] : [...resolved.state.expenseCategories];
    return HttpResponse.json({ items });
  }),

  http.post(`${BASE}/expense-categories`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateExpenseCategoryRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    if (
      state.expenseCategories.some(
        (c) => c.token.toUpperCase() === parsedBody.data.token.toUpperCase()
      )
    ) {
      return errorResponse(409, "CATEGORY_TOKEN_TAKEN", "Category token is already in use", [
        { field: "token", message: `Token EXP_${parsedBody.data.token} already exists` },
      ]);
    }

    const category: ExpenseCategoryDto = {
      id: newUuidV7(),
      name: parsedBody.data.name,
      token: parsedBody.data.token,
      status: "active",
      createdAt: nowIso(),
    };
    state.expenseCategories.push(category);
    notifyMockDbChanged();
    return HttpResponse.json(category, { status: 201 });
  }),

  http.patch(`${BASE}/expense-categories/:categoryId`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.categoryId, "categoryId");
    if ("response" in parsedId) return parsedId.response;

    const category = resolved.state.expenseCategories.find(
      (c) => c.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!category) return errorResponse(404, "CATEGORY_NOT_FOUND", "Expense category not found");

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateExpenseCategoryRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (
      parsedBody.data.token &&
      resolved.state.expenseCategories.some(
        (c) =>
          c.id !== category.id && c.token.toUpperCase() === parsedBody.data.token!.toUpperCase()
      )
    ) {
      return errorResponse(409, "CATEGORY_TOKEN_TAKEN", "Category token is already in use", [
        { field: "token", message: `Token EXP_${parsedBody.data.token} already exists` },
      ]);
    }

    if (parsedBody.data.name !== undefined) category.name = parsedBody.data.name;
    if (parsedBody.data.token !== undefined) category.token = parsedBody.data.token;
    notifyMockDbChanged();
    return HttpResponse.json(category);
  }),

  http.post(`${BASE}/expense-categories/:categoryId/archive`, ({ params }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.categoryId, "categoryId");
    if ("response" in parsedId) return parsedId.response;

    const category = resolved.state.expenseCategories.find(
      (c) => c.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!category) return errorResponse(404, "CATEGORY_NOT_FOUND", "Expense category not found");

    category.status = "archived";
    notifyMockDbChanged();
    return HttpResponse.json(category);
  }),

  http.get(`${BASE}/expenses`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ListExpensesQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { walletId, fileId, clientId, categoryId, status, from, to, page, pageSize } =
      parsedQuery.data;
    let items = currentMockControls().empty ? [] : visibleMoney(request, resolved).expenses();
    if (walletId) items = items.filter((e) => e.walletId.toLowerCase() === walletId.toLowerCase());
    if (fileId) items = items.filter((e) => e.fileId?.toLowerCase() === fileId.toLowerCase());
    if (clientId) items = items.filter((e) => e.clientId?.toLowerCase() === clientId.toLowerCase());
    if (categoryId) {
      items = items.filter((e) => e.categoryId.toLowerCase() === categoryId.toLowerCase());
    }
    if (status) items = items.filter((e) => e.status === status);
    if (from) items = items.filter((e) => e.spentOn >= from);
    if (to) items = items.filter((e) => e.spentOn <= to);
    const clientNames = clientNamesOf(getMockDb(), resolved.tenantId, resolved.officeRecord.id);
    items = applyMoneyListQuery(items, parsedQuery.data, {
      amount: (e) => e.amountMinor,
      searchIn: (e) => [
        e.number,
        e.description,
        e.clientId ? clientNames.get(e.clientId.toLowerCase()) : null,
        walletNameOf(resolved.state, e.walletId),
      ],
      sortBy: {
        number: (e) => e.number,
        spentOn: (e) => e.spentOn,
        amount: (e) => e.amountMinor,
        category: (e) => e.categoryName,
        status: (e) => e.status,
      },
    });

    return HttpResponse.json(paginate(items, { page, pageSize }));
  }),

  http.get(`${BASE}/expenses/totals`, ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedQuery = ExpenseTotalsQuerySchema.safeParse(searchParams(request));
    if (!parsedQuery.success) return validationErrorResponse(parsedQuery.error);

    const { fileId, from, to } = parsedQuery.data;
    const byCategory = new Map<
      string,
      { categoryId: string; token: string; name: string; totalMinor: number }
    >();

    for (const exp of resolved.state.expenses) {
      if (exp.status !== "recorded") continue;
      if (exp.fileId?.toLowerCase() !== fileId.toLowerCase()) continue;
      if (from && exp.spentOn < from) continue;
      if (to && exp.spentOn > to) continue;

      const current = byCategory.get(exp.categoryId);
      if (current) {
        current.totalMinor += exp.amountMinor;
      } else {
        byCategory.set(exp.categoryId, {
          categoryId: exp.categoryId,
          token: exp.categoryToken,
          name: exp.categoryName,
          totalMinor: exp.amountMinor,
        });
      }
    }

    return HttpResponse.json({
      fileId,
      from: from ?? null,
      to: to ?? null,
      categories: [...byCategory.values()],
    });
  }),

  http.post(`${BASE}/expenses`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedKey = parseOptionalIdempotencyKey(request);
    if ("response" in parsedKey) return parsedKey.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = CreateExpenseRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const requestHash = buildIdempotencyHash("expenses.create", parsedBody.data);
    const replay = matchIdempotencyEntry(state, parsedKey.key, requestHash);
    if (replay) return replay;
    const today = todayCalendarDate();
    const spentOn = parsedBody.data.spentOn ?? today;
    if (spentOn > today) {
      return errorResponse(422, "VALIDATION_ERROR", "Spent-on date cannot be in the future", [
        { field: "spentOn", message: "Spent-on date cannot be in the future" },
      ]);
    }

    const category = state.expenseCategories.find(
      (c) => c.id.toLowerCase() === parsedBody.data.categoryId.toLowerCase()
    );
    if (!category) return errorResponse(404, "CATEGORY_NOT_FOUND", "Expense category not found");
    if (category.status === "archived") {
      return errorResponse(
        409,
        "CATEGORY_ARCHIVED",
        "Archived categories cannot accept new expenses"
      );
    }

    if (parsedBody.data.fileId) {
      const file = state.files.find(
        (f) => f.id.toLowerCase() === parsedBody.data.fileId!.toLowerCase()
      );
      if (!file) return errorResponse(404, "FILE_NOT_FOUND", "File not found");
      if (
        parsedBody.data.clientId &&
        file.clientId &&
        file.clientId.toLowerCase() !== parsedBody.data.clientId.toLowerCase()
      ) {
        return errorResponse(
          422,
          "FILE_CLIENT_MISMATCH",
          "Selected client does not match the linked file's client"
        );
      }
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
        return errorResponse(403, "NOT_WALLET_OWNER", "You can only spend from your own wallet");
      }
      wallet = found;
    } else {
      wallet = ensureOwnWallet(state, actor.userId, actor.name, now);
    }

    const expense: ExpenseDto = {
      id: newUuidV7(),
      number: `EXP-${String(state.seq.exp++).padStart(4, "0")}`,
      walletId: wallet.id,
      categoryId: category.id,
      categoryToken: category.token,
      categoryName: category.name,
      amountMinor: parsedBody.data.amountMinor,
      description: parsedBody.data.description,
      spentOn,
      fileId: parsedBody.data.fileId ?? null,
      clientId: parsedBody.data.clientId ?? null,
      status: "recorded",
      voidReason: null,
      voidedAt: null,
      createdBy: actor.userId,
      createdAt: now,
    };

    state.expenses.unshift(expense);
    postWalletEntry(state, wallet, {
      kind: "expense",
      amountMinor: -expense.amountMinor,
      expenseId: expense.id,
      note: expense.description,
      performedBy: actor.userId,
      createdAt: now,
    });

    if (expense.fileId) {
      const file = state.files.find((f) => f.id.toLowerCase() === expense.fileId!.toLowerCase());
      if (file) {
        file.totalExpensesMinor += expense.amountMinor;
        file.updatedAt = now;
      }
    }

    recordIdempotencyEntry(state, parsedKey.key, requestHash, 201, expense, now);
    notifyMockDbChanged();
    return HttpResponse.json(expense, { status: 201 });
  }),

  http.post(`${BASE}/expenses/:expenseId/void`, async ({ params, request }) => {
    const resolved = resolveTenantOfficeState(params);
    if ("response" in resolved) return resolved.response;

    const parsedId = parseUuidParam(params.expenseId, "expenseId");
    if ("response" in parsedId) return parsedId.response;

    const expense = visibleMoney(request, resolved).expenses().find(
      (e) => e.id.toLowerCase() === parsedId.id.toLowerCase()
    );
    if (!expense) return errorResponse(404, "EXPENSE_NOT_FOUND", "Expense not found");
    if (expense.status === "voided") {
      return errorResponse(409, "EXPENSE_ALREADY_VOIDED", "Expense has already been voided");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = VoidExpenseRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const wallet = resolved.state.wallets.find(
      (w) => w.id.toLowerCase() === expense.walletId.toLowerCase()
    );
    if (!wallet) return errorResponse(404, "WALLET_NOT_FOUND", "Wallet not found");

    const now = nowIso();
    const actor = resolveActor(request, resolved.state);
    expense.status = "voided";
    expense.voidReason = parsedBody.data.reason;
    expense.voidedAt = now;

    postWalletEntry(resolved.state, wallet, {
      kind: "expense_void",
      amountMinor: expense.amountMinor,
      expenseId: expense.id,
      reason: parsedBody.data.reason,
      performedBy: actor.userId,
      createdAt: now,
    });

    if (expense.fileId) {
      const file = resolved.state.files.find(
        (f) => f.id.toLowerCase() === expense.fileId!.toLowerCase()
      );
      if (file) {
        file.totalExpensesMinor = Math.max(0, file.totalExpensesMinor - expense.amountMinor);
        file.updatedAt = now;
      }
    }

    notifyMockDbChanged();
    return HttpResponse.json(expense);
  }),
];
