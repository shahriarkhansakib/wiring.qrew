import { HttpResponse, http } from "msw";
import {
  TENANT_SETTINGS_ERROR_CODES as CODES,
  UpdateTenantSettingsRequestSchema,
  UuidV7Schema,
  type TenantSettingsDto,
} from "@/contracts";
import { normalizePlanCurrency, type DataStore } from "@/lib/data-store";
import { majorNumberToMinor } from "@/lib/money";
import { getTenantDomain } from "@/lib/workspace-config";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { toIsoTimestamp, toLifecycleStatus } from "../mappers";
import { parseJsonBody } from "../office-state";

const SETTINGS_PATH = "*/api/v1/tenants/:tenantId/settings";

type BuildSettingsResult =
  | { ok: true; dto: TenantSettingsDto }
  | { ok: false; response: ReturnType<typeof errorResponse> };

function toTenantSettingsDto(db: DataStore, tenantId: string): BuildSettingsResult {
  const tenant = db.getTenantById(tenantId);
  if (!tenant) {
    return { ok: false, response: errorResponse(404, CODES.tenantNotFound, "Tenant not found") };
  }

  const planName = tenant.plan;
  const planRecord = planName ? db.getSubscriptionPlan(planName) : undefined;
  if (!planRecord) {
    return {
      ok: false,
      response: errorResponse(404, CODES.planNotFound, "Subscription plan not found for tenant"),
    };
  }

  const lifecycleStatus = toLifecycleStatus(tenant.status);
  const currency = normalizePlanCurrency(planRecord.currency);

  return {
    ok: true,
    dto: {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: lifecycleStatus === "suspended" ? "suspended" : "active",
      lifecycleStatus,
      createdAt: toIsoTimestamp(tenant.createdAt),
      domain: getTenantDomain(db, tenant.id),
      ownerName: tenant.ownerName ?? "",
      ownerEmail: tenant.ownerEmail ?? "",
      plan: {
        name: planRecord.name,
        currency,
        monthlyPriceMinor: majorNumberToMinor(planRecord.monthlyPrice ?? 0, currency),
        annualPriceMinor: majorNumberToMinor(planRecord.annualPrice ?? 0, currency),
        officesLimit: planRecord.quotas.offices,
        entitlements: planRecord.entitlements.filter((e) => e.included).map((e) => e.name),
      },
    },
  };
}

export const tenantSettingsHandlers = [
  http.get(SETTINGS_PATH, ({ params }) => {
    const parsedId = UuidV7Schema.safeParse(params.tenantId);
    if (!parsedId.success) {
      return errorResponse(422, CODES.validationError, "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]);
    }
    const result = toTenantSettingsDto(getMockDb(), parsedId.data);
    if (!result.ok) return result.response;
    return HttpResponse.json(result.dto);
  }),

  http.patch(SETTINGS_PATH, async ({ params, request }) => {
    const parsedId = UuidV7Schema.safeParse(params.tenantId);
    if (!parsedId.success) {
      return errorResponse(422, CODES.validationError, "Invalid tenant id", [
        { field: "tenantId", message: "Expected a UUIDv7 tenant id" },
      ]);
    }

    const db = getMockDb();
    const existing = db.getTenantById(parsedId.data);
    if (!existing) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateTenantSettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    if (parsedBody.data.domain !== undefined) {
      const nextDomainLower = parsedBody.data.domain.trim().toLowerCase();
      const conflict = db
        .getTenants()
        .some(
          (t) =>
            t.id !== existing.id && getTenantDomain(db, t.id).trim().toLowerCase() === nextDomainLower
        );
      if (conflict) {
        return errorResponse(
          409,
          CODES.domainTaken,
          `Domain "${parsedBody.data.domain.trim()}" is already assigned to another tenant.`
        );
      }
    }

    db.updateTenant(existing.id, {
      ...(parsedBody.data.name !== undefined ? { name: parsedBody.data.name.trim() } : {}),
      ...(parsedBody.data.domain !== undefined ? { domain: parsedBody.data.domain.trim() } : {}),
    });
    notifyMockDbChanged();

    const updated = toTenantSettingsDto(db, existing.id);
    if (!updated.ok) return updated.response;
    return HttpResponse.json(updated.dto);
  }),
];
