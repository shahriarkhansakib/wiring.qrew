import { HttpResponse, http } from "msw";
import {
  CURRENCY_MINOR_UNITS,
  OFFICE_ERROR_CODES as CODES,
  UpdateOfficeCurrencyRequestSchema,
  UpdateOfficeSettingsRequestSchema,
  UuidV7Schema,
  type CommerceOfficeSettingsDto,
  type OfficeSettingsDto,
  type PermissionKey,
} from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { getFinancesOfficeState } from "../finances-state";
import { getInvoiceTemplateState } from "../invoice-template-state";
import { getInvoicesState } from "../invoices-state";
import { getPlatformOfficeModulesState } from "../office-modules-state";
import { relabelOfficeCurrency } from "../office-currency-helpers";
import {
  hasOfficeMoneyRecords,
  nowIso,
  parseJsonBody,
  resolveOffice,
  type OfficeMockState,
} from "../office-state";
import { buildAccessSnapshot } from "./access";

const SETTINGS_PATH = "*/api/v1/offices/:officeId/settings";
const COMMERCE_SETTINGS_PATH = "*/api/v1/tenants/:tenantId/offices/:officeId/commerce/settings";
const PLATFORM_CURRENCY_PATH = "*/api/v1/platform/tenants/:tenantId/offices/:officeId/currency";

function toOfficeSettingsDto(state: OfficeMockState): OfficeSettingsDto {
  return {
    officeId: state.officeId,
    currency: state.currency,
    updatedAt: state.settingsUpdatedAt,
  };
}

function toCommerceOfficeSettingsDto(state: OfficeMockState): CommerceOfficeSettingsDto {
  return {
    currency: state.currency,
    minorUnits: CURRENCY_MINOR_UNITS[state.currency] ?? 2,
  };
}

function resolveTenantOffice(
  rawParams: Record<string, unknown>,
  options?: { requireSettingsGrant?: boolean; permission?: PermissionKey }
) {
  const db = getMockDb();
  if (options?.permission) {
    const snapshot = buildAccessSnapshot(db);
    const check = can(snapshot, options.permission, { type: "platform" });
    if (!check.allowed) {
      return {
        response: errorResponse(403, "FORBIDDEN", `Missing permission "${options.permission}"`),
      };
    }
  }

  const tenantParsed = UuidV7Schema.safeParse(rawParams.tenantId);
  if (!tenantParsed.success) {
    return {
      response: errorResponse(422, CODES.validationError, "Invalid tenantId", [
        { field: "tenantId", message: "Expected a UUIDv7 tenantId" },
      ]),
    };
  }
  const officeParsed = UuidV7Schema.safeParse(rawParams.officeId);
  if (!officeParsed.success) {
    return {
      response: errorResponse(422, CODES.validationError, "Invalid officeId", [
        { field: "officeId", message: "Expected a UUIDv7 officeId" },
      ]),
    };
  }

  const tenant = db.getTenantById(tenantParsed.data);
  if (!tenant) {
    return { response: errorResponse(404, "TENANT_NOT_FOUND", "Tenant was not found") };
  }
  const office = db
    .getOfficesByTenant(tenant.id)
    .find((o) => o.id.toLowerCase() === officeParsed.data.toLowerCase());
  if (!office) {
    return { response: errorResponse(404, CODES.officeNotFound, "Office was not found") };
  }

  if (options?.requireSettingsGrant) {
    const modules = getPlatformOfficeModulesState(db, tenant.id, office.id);
    if (!modules.granted.includes("settings")) {
      return {
        response: errorResponse(
          403,
          "MODULE_NOT_GRANTED",
          "The settings module is not granted to this office"
        ),
      };
    }
  }

  const resolved = resolveOffice(db, { officeId: office.id });
  if ("response" in resolved) return resolved;
  return { db, tenant, state: resolved.state };
}

export const officeSettingsHandlers = [
  http.get(SETTINGS_PATH, ({ params }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    return HttpResponse.json(toOfficeSettingsDto(resolved.state));
  }),

  http.patch(SETTINGS_PATH, async ({ params, request }) => {
    const resolved = resolveOffice(getMockDb(), params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeSettingsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { state } = resolved;
    const nextCurrency = parsedBody.data.currency;
    if (nextCurrency === state.currency) {
      return HttpResponse.json(toOfficeSettingsDto(state));
    }

    if (hasOfficeMoneyRecords(state)) {
      return errorResponse(
        409,
        CODES.currencyLocked,
        "Office currency cannot change once money records exist"
      );
    }

    const now = nowIso();
    state.currency = nextCurrency;
    state.settingsUpdatedAt = now;
    for (const staff of state.staffs) {
      staff.currency = nextCurrency;
      staff.updatedAt = now;
    }
    for (const file of state.files) {
      file.currency = nextCurrency;
      file.updatedAt = now;
    }

    notifyMockDbChanged();
    return HttpResponse.json(toOfficeSettingsDto(state));
  }),

  http.get(COMMERCE_SETTINGS_PATH, ({ params }) => {
    const resolved = resolveTenantOffice(params);
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(toCommerceOfficeSettingsDto(resolved.state));
  }),

  http.get(PLATFORM_CURRENCY_PATH, ({ params }) => {
    const resolved = resolveTenantOffice(params, {
      requireSettingsGrant: true,
      permission: "platform.office.module.read",
    });
    if ("response" in resolved) return resolved.response;
    return HttpResponse.json(toCommerceOfficeSettingsDto(resolved.state));
  }),

  http.put(PLATFORM_CURRENCY_PATH, async ({ params, request }) => {
    const resolved = resolveTenantOffice(params, {
      requireSettingsGrant: true,
      permission: "platform.office.module.update",
    });
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeCurrencyRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { db, state, tenant } = resolved;
    const nextCurrency = parsedBody.data.currency;
    if (nextCurrency === state.currency) {
      return HttpResponse.json(toCommerceOfficeSettingsDto(state));
    }

    const oldDecimals = CURRENCY_MINOR_UNITS[state.currency] ?? 2;
    const newDecimals = CURRENCY_MINOR_UNITS[nextCurrency] ?? 2;
    if (oldDecimals !== newDecimals && hasOfficeMoneyRecords(state)) {
      return errorResponse(
        409,
        "CURRENCY_DECIMALS_LOCKED",
        `Cannot change currency from ${state.currency} (${oldDecimals} decimals) to ${nextCurrency} (${newDecimals} decimals) because this office already has recorded amounts; changing decimal places would alter existing values`
      );
    }

    // Its amounts would become indistinguishable from the office's own.
    const finances = getFinancesOfficeState(db, tenant.id, state.officeId);
    const invoices = getInvoicesState({ db, tenantId: tenant.id, officeId: state.officeId }).invoices;
    if (
      finances.entries.some((e) => e.currency === nextCurrency) ||
      invoices.some((i) => i.status !== "draft" && i.currency === nextCurrency)
    ) {
      return errorResponse(
        409,
        "CURRENCY_IN_USE",
        `Cannot change the office currency to ${nextCurrency}: payments, balances or issued invoices already use it beside ${state.currency}`
      );
    }
    // Drafts and templates that named it join the office currency.
    for (const item of [...invoices, ...getInvoiceTemplateState(db, state.officeId).templates]) {
      if (item.currency === nextCurrency) item.currency = null;
    }

    relabelOfficeCurrency(db, state, nextCurrency);
    notifyMockDbChanged();
    return HttpResponse.json(toCommerceOfficeSettingsDto(state));
  }),
];
