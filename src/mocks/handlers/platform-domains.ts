import { HttpResponse, http } from "msw";
import {
  AddPlatformEmailSenderRequestSchema,
  AddPlatformTenantDomainRequestSchema,
  PLATFORM_DOMAIN_ERROR_CODES as CODES,
  PlatformTenantDomainItemParamsSchema,
  PlatformTenantDomainTenantParamsSchema,
  TenantBrandUpdateSchema,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type { Tenant } from "@/lib/types";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { nowIso, parseJsonBody } from "../office-state";
import {
  buildDomainRecords,
  buildEmailSenderRecords,
  createPendingDomain,
  getTenantDomainsState,
  isHostnameTaken,
  toPlatformTenantDomainsResponse,
  toTenantBrandDto,
} from "../platform-domains-state";

const DOMAINS_BASE = "*/api/v1/platform/tenants/:tenantId/domains";
const BRAND_BASE = "*/api/v1/platform/tenants/:tenantId/brand";

function resolveTenant(
  db: DataStore,
  params: Record<string, unknown>
): { tenant: Tenant } | { response: Response } {
  const parsed = PlatformTenantDomainTenantParamsSchema.safeParse({ tenantId: params.tenantId });
  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid tenant id") };
  }
  const targetId = parsed.data.tenantId.toLowerCase();
  const tenant = db.getTenants().find((t) => t.id.toLowerCase() === targetId);
  if (!tenant) {
    return { response: errorResponse(404, CODES.tenantNotFound, "Tenant not found") };
  }
  return { tenant };
}

function resolveTenantAndDomain(db: DataStore, params: Record<string, unknown>) {
  const parsed = PlatformTenantDomainItemParamsSchema.safeParse({
    tenantId: params.tenantId,
    domainId: params.domainId,
  });
  if (!parsed.success) {
    return { response: validationErrorResponse(parsed.error, "Invalid route parameters") };
  }
  const tenant = db
    .getTenants()
    .find((t) => t.id.toLowerCase() === parsed.data.tenantId.toLowerCase());
  if (!tenant) {
    return { response: errorResponse(404, CODES.tenantNotFound, "Tenant not found") };
  }
  const state = getTenantDomainsState(db, tenant);
  const domain = state.domains.find(
    (d) => d.id.toLowerCase() === parsed.data.domainId.toLowerCase()
  );
  if (!domain) {
    return { response: errorResponse(404, CODES.domainNotFound, "Domain not found") };
  }
  return { tenant, state, domain };
}

export const platformDomainHandlers = [
  http.get(DOMAINS_BASE, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const state = getTenantDomainsState(db, resolved.tenant);
    return HttpResponse.json(
      toPlatformTenantDomainsResponse(resolved.tenant, state, currentMockControls().empty)
    );
  }),

  http.post(DOMAINS_BASE, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = AddPlatformTenantDomainRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid hostname");

    if (isHostnameTaken(db, parsed.data.hostname)) {
      return errorResponse(
        409,
        CODES.hostnameTaken,
        `Hostname "${parsed.data.hostname}" is already assigned to another organization.`,
        [
          {
            field: "hostname",
            code: CODES.hostnameTaken,
            message: "This hostname is already in use.",
          },
        ]
      );
    }

    const state = getTenantDomainsState(db, resolved.tenant);
    const created = createPendingDomain(resolved.tenant.id, parsed.data.hostname);
    state.domains.push(created);
    notifyMockDbChanged();
    return HttpResponse.json(created, { status: 201 });
  }),

  http.post(`${DOMAINS_BASE}/email-sender`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = AddPlatformEmailSenderRequestSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid sender domain");

    const state = getTenantDomainsState(db, resolved.tenant);
    state.emailSender = {
      domain: parsed.data.domain,
      fromAddress: `no-reply@${parsed.data.domain}`,
      status: "pending",
      records: buildEmailSenderRecords(parsed.data.domain, "pending", null),
      lastCheckedAt: null,
    };
    notifyMockDbChanged();
    return HttpResponse.json(state.emailSender, { status: 201 });
  }),

  http.post(`${DOMAINS_BASE}/email-sender/check`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const state = getTenantDomainsState(db, resolved.tenant);
    if (!state.emailSender.domain) {
      return errorResponse(
        409,
        CODES.emailSenderNotConfigured,
        "Configure an email sender domain before running a check."
      );
    }

    const now = nowIso();
    const isFailing = state.emailSender.domain.startsWith("failing.");
    state.emailSender = {
      ...state.emailSender,
      status: isFailing ? "failing" : "verified",
      records: buildEmailSenderRecords(
        state.emailSender.domain,
        isFailing ? "failing" : "verified",
        now
      ),
      lastCheckedAt: now,
    };
    notifyMockDbChanged();
    return HttpResponse.json(state.emailSender);
  }),

  http.post(`${DOMAINS_BASE}/:domainId/check`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndDomain(db, params);
    if ("response" in resolved) return resolved.response;

    const { state, domain } = resolved;
    if (domain.status === "removed") {
      return errorResponse(409, CODES.domainAlreadyRemoved, "Removed domains cannot be checked.");
    }

    const now = nowIso();
    const isFailingHost = domain.hostname.startsWith("failing.");
    if (domain.status === "active" && isFailingHost) {
      // ADR-0012 / Qrew#149: a failing recheck is surfaced on an active host without deactivating it.
      domain.records = buildDomainRecords(
        domain.hostname,
        "failing",
        now,
        "DNS CNAME no longer points to cname.vercel-dns.com."
      );
      domain.lastCheckedAt = now;
      domain.lastRecheckFailed = true;
      domain.lastRecheckError = "DNS CNAME no longer points to cname.vercel-dns.com.";
      domain.updatedAt = now;
    } else {
      domain.status = "active";
      domain.records = buildDomainRecords(domain.hostname, "verified", now);
      domain.lastCheckedAt = now;
      domain.lastRecheckFailed = false;
      domain.lastRecheckError = null;
      domain.updatedAt = now;
      if (!state.domains.some((d) => d.status === "active" && d.isPrimary)) {
        domain.isPrimary = true;
      }
    }

    notifyMockDbChanged();
    return HttpResponse.json(domain);
  }),

  http.post(`${DOMAINS_BASE}/:domainId/primary`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndDomain(db, params);
    if ("response" in resolved) return resolved.response;

    const { state, domain } = resolved;
    if (domain.status !== "active") {
      return errorResponse(
        409,
        CODES.domainNotActive,
        "Only an active domain can be set as the primary address."
      );
    }

    const now = nowIso();
    for (const item of state.domains) {
      item.isPrimary = item.id === domain.id;
      if (item.id === domain.id) item.updatedAt = now;
    }
    notifyMockDbChanged();
    return HttpResponse.json(domain);
  }),

  http.delete(`${DOMAINS_BASE}/:domainId`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenantAndDomain(db, params);
    if ("response" in resolved) return resolved.response;

    const { state, domain } = resolved;
    if (domain.status === "removed") {
      return errorResponse(409, CODES.domainAlreadyRemoved, "This domain is already removed.");
    }

    const now = nowIso();
    const wasPrimary = domain.isPrimary;
    domain.status = "removed";
    domain.isPrimary = false;
    domain.updatedAt = now;
    if (wasPrimary) {
      const nextActive = state.domains.find((d) => d.status === "active");
      if (nextActive) {
        nextActive.isPrimary = true;
        nextActive.updatedAt = now;
      }
    }
    notifyMockDbChanged();
    return HttpResponse.json(domain);
  }),

  http.get(BRAND_BASE, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const state = getTenantDomainsState(db, resolved.tenant);
    return HttpResponse.json(toTenantBrandDto(resolved.tenant, state));
  }),

  http.patch(BRAND_BASE, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveTenant(db, params);
    if ("response" in resolved) return resolved.response;
    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;
    const parsed = TenantBrandUpdateSchema.safeParse(json.body);
    if (!parsed.success) return validationErrorResponse(parsed.error, "Invalid brand payload");

    const state = getTenantDomainsState(db, resolved.tenant);
    if (parsed.data.displayName !== undefined) {
      state.brand.displayName = parsed.data.displayName;
    }
    if (parsed.data.logoUrl !== undefined) {
      state.brand.logoUrl = parsed.data.logoUrl;
    }
    if (parsed.data.iconUrl !== undefined) {
      state.brand.iconUrl = parsed.data.iconUrl;
    }
    notifyMockDbChanged();
    return HttpResponse.json(toTenantBrandDto(resolved.tenant, state));
  }),
];
