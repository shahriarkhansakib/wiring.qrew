import { HttpResponse, http } from "msw";
import type { z } from "zod";
import {
  AccountTenantParamsSchema,
  AuditLogQuerySchema,
  CreateTenantRequestSchema,
  TenantPortalSlugParamsSchema,
  type SessionResponseDto,
  type TenantAuditLogListResponse,
  type TenantWithRoleDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import { currentMockControls } from "../inject";
import { toAuditLogDto, toTenantPortalSummary, toTenantWithRoleDto } from "../mappers";
import { getTwoFactorState } from "./auth-helpers";

function readMockMfaFlag(email: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem("qrew_2fa_qrew-account") === "true" ||
      window.localStorage.getItem(`qrew_2fa_${email}`) === "true"
    );
  } catch {
    return false;
  }
}

async function readJsonBody<T extends z.ZodType>(
  request: Request,
  schema: T,
): Promise<{ data: z.infer<T> } | { response: Response }> {
  let json: unknown;
  try {
    const text = await request.text();
    json = text ? (JSON.parse(text) as unknown) : undefined;
  } catch {
    return {
      response: errorResponse(400, "VALIDATION_ERROR", "The request body is not valid JSON"),
    };
  }
  const parsed = schema.safeParse(json ?? {});
  return parsed.success
    ? { data: parsed.data }
    : { response: validationErrorResponse(parsed.error, "Invalid tenant payload") };
}

/**
 * Account Hub & Tenant Portal slug lookup handlers.
 * Permissions are enforced by qrew1 (`GET /me`, `GET/POST /tenants`, `GET /t/{tenantSlug}`,
 * `GET /tenants/{tenantId}/audit-logs`); 401/403 in mock come from `?mock_error=` (#3).
 */
export const accountHandlers = [
  http.get("*/api/v1/me", () => {
    const db = getMockDb();
    const holder = db.getAccountHolderUser();
    const body: SessionResponseDto = {
      authenticated: true,
      user: {
        id: holder.id,
        email: holder.email,
        name: holder.name,
        emailVerified: true,
        mfaEnabled: getTwoFactorState(db, holder.email).enabled || readMockMfaFlag(holder.email),
      },
    };
    return HttpResponse.json(body);
  }),

  http.get("*/api/v1/tenants", () => {
    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies TenantWithRoleDto[]);
    }
    const db = getMockDb();
    const holder = db.getAccountHolderUser();
    const body: TenantWithRoleDto[] = db
      .getTenantsForAccount(holder.id, holder.email)
      .map((tenant) => toTenantWithRoleDto(tenant, holder, db.data.tenantMembers));
    return HttpResponse.json(body);
  }),

  http.post("*/api/v1/tenants", async ({ request }) => {
    const bodyResult = await readJsonBody(request, CreateTenantRequestSchema);
    if ("response" in bodyResult) return bodyResult.response;

    const db = getMockDb();
    const { name, slug } = bodyResult.data;
    if (db.data.tenants.some((t) => t.slug === slug)) {
      return errorResponse(
        409,
        "TENANT_SLUG_TAKEN",
        `A sub-platform with slug "/t/${slug}" already exists.`,
        [
          {
            field: "slug",
            code: "TENANT_SLUG_TAKEN",
            message: `Slug "${slug}" is already taken`,
          },
        ],
      );
    }

    const holder = db.getAccountHolderUser();
    const created = db.createTenantFromAccountHub({
      name,
      slug,
      ownerName: holder.name,
      ownerEmail: holder.email,
      userId: holder.id,
    });
    notifyMockDbChanged();

    const withCounts = db.getTenants().find((t) => t.id === created.id) ?? {
      ...created,
      officeCount: 0,
      memberCount: 1,
    };
    return HttpResponse.json(toTenantWithRoleDto(withCounts, holder, db.data.tenantMembers), {
      status: 201,
    });
  }),

  http.get("*/api/v1/t/:tenantSlug", ({ params }) => {
    const parsed = TenantPortalSlugParamsSchema.safeParse(params);
    if (!parsed.success) {
      return validationErrorResponse(parsed.error, "Invalid tenant slug");
    }

    const db = getMockDb();
    const tenant = db.getTenants().find((t) => t.slug === parsed.data.tenantSlug);
    if (!tenant) {
      return errorResponse(
        404,
        "TENANT_NOT_FOUND",
        `Sub-platform "/t/${parsed.data.tenantSlug}" not found`,
      );
    }
    return HttpResponse.json(toTenantPortalSummary(tenant));
  }),

  http.get("*/api/v1/tenants/:tenantId/audit-logs", ({ params, request }) => {
    const routeParsed = AccountTenantParamsSchema.safeParse(params);
    if (!routeParsed.success) {
      return validationErrorResponse(routeParsed.error, "Invalid tenant id");
    }

    const queryRaw = Object.fromEntries(new URL(request.url).searchParams.entries());
    const queryParsed = AuditLogQuerySchema.safeParse(queryRaw);
    if (!queryParsed.success) {
      return validationErrorResponse(queryParsed.error, "Invalid audit log query");
    }

    const db = getMockDb();
    const tenantId = routeParsed.data.tenantId.toLowerCase();
    const tenant = db.getTenants().find((t) => t.id === tenantId);
    if (!tenant) {
      return errorResponse(404, "TENANT_NOT_FOUND", "Tenant not found");
    }

    if (currentMockControls().empty) {
      return HttpResponse.json([] satisfies TenantAuditLogListResponse);
    }

    const officeIds = new Set(db.getOfficesByTenant(tenant.id).map((o) => o.id));
    const mapped = db
      .getAuditLogs()
      .filter(
        (log) =>
          log.resourceId === tenant.id ||
          officeIds.has(log.resourceId) ||
          log.description.toLowerCase().includes(tenant.name.toLowerCase()),
      )
      .map((log) =>
        toAuditLogDto(log, {
          tenantId: tenant.id,
          officeIds,
          users: db.data.users,
        }),
      )
      .filter((log) => {
        if (queryParsed.data.scopeType && log.scopeType !== queryParsed.data.scopeType) {
          return false;
        }
        if (queryParsed.data.action && log.action !== queryParsed.data.action) {
          return false;
        }
        return true;
      })
      .slice(0, queryParsed.data.limit);

    return HttpResponse.json(mapped satisfies TenantAuditLogListResponse);
  }),
];
