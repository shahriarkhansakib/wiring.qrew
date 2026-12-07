import { HttpResponse, http } from "msw";
import type { z } from "zod";
import {
  CreateSubscriptionPlanRequestSchema,
  DeleteSubscriptionPlanQuerySchema,
  PaginationQuerySchema,
  SUBSCRIPTION_PLAN_ERROR_CODES as CODES,
  SubscriptionPlanListQuerySchema,
  SubscriptionPlanParamsSchema,
  UpdateSubscriptionPlanRequestSchema,
  type PaginationMeta,
  type PaginationQuery,
  type SubscriptionPlanDto,
  type SubscriptionPlanListResponse,
  type SubscriptionPlanTenantListResponse,
} from "@/contracts";
import { normalizePlanCurrency, type DataStore } from "@/lib/data-store";
import { minorToMajorNumber } from "@/lib/money";
import type { SubscriptionPlan } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { uuidToLegacyId } from "../ids";
import { currentMockControls } from "../inject";
import { isTenantOnPlan, toPlatformTenantListItem, toSubscriptionPlanDto } from "../mappers";

/**
 * Platform → subscription plans (proposed; the rules are in src/contracts/AGENTS.md).
 * Permissions (enforced by qrew1, not by the mock): `platform:plans:read` for GET,
 * `platform:plans:manage` for writes. 403 only comes from `?mock_error=403` (#3).
 */

const BASE = "*/api/v1/platform/subscription-plans";

type ErrorDetail = { field?: string; message: string; code?: string };

function paginate<T>(all: T[], query: PaginationQuery): { items: T[]; meta: PaginationMeta } {
  const { page, pageSize } = query;
  const start = (page - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize),
    meta: {
      page,
      pageSize,
      totalItems: all.length,
      totalPages: Math.ceil(all.length / pageSize),
    },
  };
}

function searchParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

function planDto(db: DataStore, plan: SubscriptionPlan): SubscriptionPlanDto {
  return toSubscriptionPlanDto(plan, db.getTenants());
}

function listBody(db: DataStore, query: PaginationQuery): SubscriptionPlanListResponse {
  const tenants = db.getTenants();
  const plans = currentMockControls().empty ? [] : db.getSubscriptionPlans();
  return paginate(
    plans.map((plan) => toSubscriptionPlanDto(plan, tenants)),
    query
  );
}

/** The plan a path's UUID names, or null (→ 404). */
function findPlan(db: DataStore, uuid: string): SubscriptionPlan | null {
  const plans = db.getSubscriptionPlans();
  const legacyId = uuidToLegacyId(
    uuid,
    plans.map((plan) => plan.id)
  );
  return legacyId ? (plans.find((plan) => plan.id === legacyId) ?? null) : null;
}

function planNotFound() {
  return errorResponse(404, CODES.notFound, "Subscription plan not found");
}

/** Parses the path params, then finds the plan: a 422 / 404 response, or the plan. */
function resolvePlan(
  db: DataStore,
  params: unknown
): { plan: SubscriptionPlan } | { response: Response } {
  const parsed = SubscriptionPlanParamsSchema.safeParse(params);
  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid plan id") };
  }
  const plan = findPlan(db, parsed.data.planId);
  return plan ? { plan } : { response: planNotFound() };
}

async function readBody<T extends z.ZodType>(
  request: Request,
  schema: T
): Promise<{ data: z.infer<T> } | { response: Response }> {
  let json: unknown;
  try {
    const text = await request.text();
    json = text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return { response: errorResponse(400, "VALIDATION_ERROR", "The request body is not valid JSON") };
  }
  const parsed = schema.safeParse(json ?? {});
  return parsed.success
    ? { data: parsed.data }
    : { response: validationErrorResponse(parsed.error) };
}

/**
 * Name and key are unique across plans, ignoring case: a plan conflicts when its key equals the
 * new key or its name equals the new name. Returns one detail per clashing field.
 */
function uniquenessConflicts(
  plans: SubscriptionPlan[],
  next: { name: string; key: string },
  exceptId: string | null
): ErrorDetail[] {
  const others = plans.filter((plan) => plan.id !== exceptId);
  const details: ErrorDetail[] = [];
  if (others.some((plan) => plan.name.toLowerCase() === next.name.toLowerCase())) {
    details.push({ field: "name", code: CODES.nameTaken, message: `A plan named "${next.name}" already exists` });
  }
  if (others.some((plan) => plan.key.toLowerCase() === next.key.toLowerCase())) {
    details.push({ field: "key", code: CODES.nameTaken, message: `A plan with the key "${next.key}" already exists` });
  }
  return details;
}

function conflictResponse(details: ErrorDetail[]) {
  return errorResponse(409, CODES.nameTaken, details[0]?.message ?? "Plan name already in use", details);
}

export const subscriptionPlanHandlers = [
  // GET /subscription-plans?page&pageSize — every plan in catalog order (built-ins first,
  // then custom plans in creation order).
  http.get(BASE, ({ request }) => {
    const query = SubscriptionPlanListQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error, "Invalid pagination");
    return HttpResponse.json(listBody(getMockDb(), query.data));
  }),

  // POST /subscription-plans/reset — restore the built-in set, delete custom plans, move their
  // tenants to Enterprise. Answers the first page of the restored list. Registered before
  // `/:planId` routes so "reset" never reads as an id.
  http.post(`${BASE}/reset`, () => {
    const db = getMockDb();
    db.resetSubscriptionPlans();
    notifyMockDbChanged();
    return HttpResponse.json(listBody(db, PaginationQuerySchema.parse({})));
  }),

  // POST /subscription-plans — create a custom plan. 201 with the plan.
  http.post(BASE, async ({ request }) => {
    const body = await readBody(request, CreateSubscriptionPlanRequestSchema);
    if ("response" in body) return body.response;
    const input = body.data;
    const key = input.key ?? input.name;

    const db = getMockDb();
    const conflicts = uniquenessConflicts(db.getSubscriptionPlans(), { name: input.name, key }, null);
    if (conflicts.length > 0) return conflictResponse(conflicts);

    const created = db.createSubscriptionPlan({
      name: input.name,
      key,
      tagline: input.tagline ?? "",
      badge: input.badge ?? "",
      accentColor: input.accentColor ?? "",
      currency: input.currency,
      monthlyPrice: minorToMajorNumber(input.monthlyPriceMinor, input.currency),
      annualPrice: minorToMajorNumber(input.annualPriceMinor, input.currency),
      isPopular: input.isPopular ?? false,
      auditRetention: input.auditRetention,
      supportSla: input.supportSla,
      quotas: input.quotas,
      entitlements: input.entitlements,
    });
    notifyMockDbChanged();
    return HttpResponse.json(planDto(db, created), { status: 201 });
  }),

  // GET /subscription-plans/{planId}
  http.get(`${BASE}/:planId`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolvePlan(db, params);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(planDto(db, resolved.plan));
  }),

  // GET /subscription-plans/{planId}/tenants?page&pageSize — the tenants on this plan, in
  // store order.
  http.get(`${BASE}/:planId/tenants`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolvePlan(db, params);
    if ("response" in resolved) return resolved.response;
    const query = PaginationQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error, "Invalid pagination");

    const tenants = currentMockControls().empty
      ? []
      : db.getTenants().filter((tenant) => isTenantOnPlan(tenant, resolved.plan.key));
    const body: SubscriptionPlanTenantListResponse = paginate(
      tenants.map(toPlatformTenantListItem),
      query.data
    );
    return HttpResponse.json(body);
  }),

  // PATCH /subscription-plans/{planId} — partial update. 200 with the plan.
  http.patch(`${BASE}/:planId`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolvePlan(db, params);
    if ("response" in resolved) return resolved.response;
    const { plan } = resolved;

    const body = await readBody(request, UpdateSubscriptionPlanRequestSchema);
    if ("response" in body) return body.response;
    const input = body.data;

    const renaming = input.name !== undefined || input.key !== undefined;
    if (renaming && !plan.isCustom) {
      const details = (["name", "key"] as const)
        .filter((field) => input[field] !== undefined)
        .map((field) => ({
          field,
          code: CODES.builtInImmutable,
          message: `A built-in plan's ${field} cannot change`,
        }));
      return errorResponse(400, CODES.builtInImmutable, "Built-in plans keep their name and key", details);
    }

    const currentCurrency = normalizePlanCurrency(plan.currency);
    const currency = input.currency ?? currentCurrency;
    if (currency !== currentCurrency) {
      const missing = (["monthlyPriceMinor", "annualPriceMinor"] as const).filter(
        (field) => input[field] === undefined
      );
      if (missing.length > 0) {
        return errorResponse(
          422,
          "VALIDATION_ERROR",
          "Changing the currency needs both prices in the new currency",
          missing.map((field) => ({ field, message: `Send the price in ${currency}` }))
        );
      }
    }

    const name = input.name ?? plan.name;
    const key = input.key ?? plan.key;
    if (renaming) {
      const conflicts = uniquenessConflicts(db.getSubscriptionPlans(), { name, key }, plan.id);
      if (conflicts.length > 0) return conflictResponse(conflicts);
    }

    const updated = db.updateSubscriptionPlan(plan.id, {
      ...(renaming ? { name, key } : {}),
      ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
      ...(input.badge !== undefined ? { badge: input.badge } : {}),
      ...(input.accentColor !== undefined ? { accentColor: input.accentColor ?? "" } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.monthlyPriceMinor !== undefined
        ? { monthlyPrice: minorToMajorNumber(input.monthlyPriceMinor, currency) }
        : {}),
      ...(input.annualPriceMinor !== undefined
        ? { annualPrice: minorToMajorNumber(input.annualPriceMinor, currency) }
        : {}),
      ...(input.isPopular !== undefined ? { isPopular: input.isPopular } : {}),
      ...(input.auditRetention !== undefined ? { auditRetention: input.auditRetention } : {}),
      ...(input.supportSla !== undefined ? { supportSla: input.supportSla } : {}),
      ...(input.quotas !== undefined ? { quotas: input.quotas } : {}),
      ...(input.entitlements !== undefined ? { entitlements: input.entitlements } : {}),
    });
    if (!updated) return planNotFound();
    notifyMockDbChanged();
    return HttpResponse.json(planDto(db, updated));
  }),

  // DELETE /subscription-plans/{planId}?reassignTo={planId} — 204. Built-in → 409; in use
  // without reassignTo → 409 PLAN_IN_USE; with it, the tenants move to that plan.
  http.delete(`${BASE}/:planId`, ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolvePlan(db, params);
    if ("response" in resolved) return resolved.response;
    const { plan } = resolved;

    const query = DeleteSubscriptionPlanQuerySchema.safeParse(searchParams(request));
    if (!query.success) return validationErrorResponse(query.error, "Invalid reassignTo");

    if (!plan.isCustom) {
      return errorResponse(409, CODES.builtIn, "Built-in plans cannot be deleted");
    }

    let target: SubscriptionPlan | null = null;
    if (query.data.reassignTo) {
      target = findPlan(db, query.data.reassignTo);
      const problem = !target
        ? { message: "No plan has this id", code: CODES.notFound }
        : target.id === plan.id
          ? { message: "Choose a different plan than the one being deleted" }
          : null;
      if (problem) {
        return errorResponse(422, "VALIDATION_ERROR", "Invalid reassignTo", [
          { field: "reassignTo", ...problem },
        ]);
      }
    }

    const tenantCount = db.getTenants().filter((tenant) => isTenantOnPlan(tenant, plan.key)).length;
    if (tenantCount > 0 && !target) {
      return errorResponse(409, CODES.inUse, `"${plan.name}" is still in use`, [
        {
          field: "reassignTo",
          code: CODES.inUse,
          message: `${tenantCount} ${tenantCount === 1 ? "tenant uses" : "tenants use"} this plan`,
        },
      ]);
    }

    db.deleteSubscriptionPlan(plan.id, target?.key ?? null);
    notifyMockDbChanged();
    return new HttpResponse(null, { status: 204 });
  }),
];
