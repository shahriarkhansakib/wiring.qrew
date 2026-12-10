import { HttpResponse, http } from "msw";
import {
  TENANT_SETTINGS_ERROR_CODES as CODES,
  UpdateTenantSettingsRequestSchema,
  UuidV7Schema,
  type TenantSettingsDto,
} from "@/contracts";
import { DEFAULT_PLAN_CURRENCY, type DataStore } from "@/lib/data-store";
import { majorNumberToMinor } from "@/lib/money";
import { getTenantDomain } from "@/lib/workspace-config";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { parseJsonBody } from "../office-state";

const SETTINGS_PATH = "*/api/v1/tenants/:tenantId/settings";

const DEFAULT_ENTITLEMENTS = [
  "Unlimited Branch Facilities & Department Hierarchies",
  "Multi-tiered Role-Based Access Control (RBAC)",
  "Real-time Operations Mesh & Facility Shift Handover",
  "Complete Audit Trail Log Retention (365 Days)",
  "Enterprise Priority Support & 99.99% Uptime Guarantee",
];

function toTenantSettingsDto(db: DataStore, tenantId: string): TenantSettingsDto | null {
  const tenant = db.getTenantById(tenantId);
  if (!tenant) return null;

  const planName = tenant.plan || "Enterprise";
  const planRecord = db.getSubscriptionPlan(planName);
  const currency = planRecord?.currency ?? DEFAULT_PLAN_CURRENCY;
  const monthlyPriceMinor = planRecord
    ? majorNumberToMinor(planRecord.monthlyPrice, currency)
    : majorNumberToMinor(1500, currency);
  const annualPriceMinor = planRecord
    ? majorNumberToMinor(planRecord.annualPrice, currency)
    : majorNumberToMinor(1200, currency);

  const createdAtIso =
    tenant.createdAt && /^\d{4}-\d{2}-\d{2}$/.test(tenant.createdAt)
      ? `${tenant.createdAt}T00:00:00.000Z`
      : tenant.createdAt || "2026-09-12T00:00:00.000Z";

  return {
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    status: tenant.status === "suspended" ? "suspended" : "active",
    createdAt: createdAtIso,
    domain: getTenantDomain(db, tenant.id),
    ownerName: tenant.ownerName || "Rafiqul Islam",
    ownerEmail: tenant.ownerEmail || "rafiq@sst.com",
    plan: {
      name: planName,
      currency,
      monthlyPriceMinor,
      annualPriceMinor,
      officesLimit: planRecord ? planRecord.quotas.offices : 999,
      entitlements: planRecord
        ? planRecord.entitlements.filter((e) => e.included).map((e) => e.name)
        : DEFAULT_ENTITLEMENTS,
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
    const dto = toTenantSettingsDto(getMockDb(), parsedId.data);
    if (!dto) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }
    return HttpResponse.json(dto);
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

    db.updateTenant(existing.id, {
      ...(parsedBody.data.name !== undefined ? { name: parsedBody.data.name.trim() } : {}),
      ...(parsedBody.data.domain !== undefined ? { domain: parsedBody.data.domain.trim() } : {}),
    });
    notifyMockDbChanged();

    const updated = toTenantSettingsDto(db, existing.id);
    if (!updated) {
      return errorResponse(404, CODES.tenantNotFound, "Tenant not found");
    }
    return HttpResponse.json(updated);
  }),
];
