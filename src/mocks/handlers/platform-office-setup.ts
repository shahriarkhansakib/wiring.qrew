/**
 * Qrew's platform mirrors of an office's setup routes (Qrew #141, #142, ADR-0011 section 5):
 * `/api/v1/platform/tenants/{tenantId}/offices/{officeId}/...`. Each request is checked here and
 * then answered by the office handler, as the API reuses the office use cases.
 */
import { HttpResponse, getResponse, http, type RequestHandler } from "msw";
import type { OfficeModuleKey, PermissionKey } from "@/contracts";
import { can } from "@/lib/access";
import { getMockDb } from "../db";
import { paymentMethodHandlers } from "../finances-payment-methods";
import { errorResponse } from "../http";
import { currentMockControls } from "../inject";
import { officeExpenseHandlers } from "../office-expenses-handlers";
import { getPlatformOfficeModulesState } from "../office-modules-state";
import { resolveTenantAndOffice } from "../office-role-mappers";
import { findInvalidRolePermissions, MOCK_PERMISSIONS } from "../permission-catalog-data";
import { buildAccessSnapshot } from "./access";
import { officeInvoiceTemplateHandlers } from "./office-invoice-templates";
import { officeRoleHandlers } from "./office-roles";
import { opsFileWorkflowHandlers } from "./ops-file-workflow";

interface Mirror {
  readonly module: OfficeModuleKey;
  /** `METHOD /path` below the office, as Qrew mounts it. Nothing else is mirrored. */
  readonly routes: RegExp;
  readonly handlers: readonly RequestHandler[];
}

const ID = "[^/]+";

const MIRRORS: readonly Mirror[] = [
  {
    module: "invoice_templates",
    routes: new RegExp(
      `^((GET|POST) /invoice-templates|(GET|PATCH) /invoice-templates/${ID}|PUT /invoice-templates/${ID}/(draft|numbering)|POST /invoice-templates/${ID}/(publish|archive|restore)|GET /invoice-templates/${ID}/(versions(/${ID})?|numbering/preview))$`
    ),
    handlers: officeInvoiceTemplateHandlers,
  },
  {
    module: "ops_files",
    routes: new RegExp(
      `^(GET /modules/ops_files/workflow|POST /modules/ops_files/stages|PUT /modules/ops_files/stages/reorder|(PATCH|DELETE) /modules/ops_files/stages/${ID}|PUT /modules/ops_files/stages/${ID}/required-fields|PUT /modules/ops_files/transitions)$`
    ),
    handlers: opsFileWorkflowHandlers,
  },
  {
    module: "expenses",
    routes: new RegExp(
      `^((GET|POST) /expense-categories|PATCH /expense-categories/${ID}|POST /expense-categories/${ID}/archive)$`
    ),
    handlers: officeExpenseHandlers,
  },
  {
    module: "finances",
    routes: new RegExp(
      `^((GET|POST) /finances/payment-methods|POST /finances/payment-methods/reorder|PATCH /finances/payment-methods/${ID}|POST /finances/payment-methods/${ID}/archive)$`
    ),
    handlers: paymentMethodHandlers,
  },
  {
    module: "roles",
    routes: new RegExp(`^((GET|POST) /roles|GET /roles/permissions|(PATCH|DELETE) /roles/${ID})$`),
    handlers: officeRoleHandlers,
  },
];

/** Every key a custom office role may hold, whatever modules the office has. */
function officeRolePermissions() {
  return MOCK_PERMISSIONS.filter((item) => {
    const { unknown, ownerOnly, ineligible } = findInvalidRolePermissions([item.key], "office");
    return unknown.length + ownerOnly.length + ineligible.length === 0;
  });
}

export const platformOfficeSetupHandlers = [
  http.all(
    "*/api/v1/platform/tenants/:tenantId/offices/:officeId/*",
    async ({ params, request }) => {
      const url = new URL(request.url);
      const path = url.pathname.split(`/offices/${String(params.officeId)}`)[1] ?? "";
      const route = `${request.method} ${path}`;
      const mirror = MIRRORS.find((candidate) => candidate.routes.test(route));
      // Module config and field definitions have their own handlers.
      if (!mirror) return undefined;

      const db = getMockDb();
      const permission: PermissionKey =
        request.method === "GET" ? "platform.office.module.read" : "platform.office.module.update";
      if (!can(buildAccessSnapshot(db), permission, { type: "platform" }).allowed) {
        return errorResponse(403, "FORBIDDEN", `Missing permission "${permission}"`);
      }
      const resolved = resolveTenantAndOffice(db, params);
      if ("response" in resolved) return resolved.response;
      // Granted is enough: the office need not have it enabled, and `office_config` is not checked.
      const { granted } = getPlatformOfficeModulesState(
        db,
        resolved.tenantId,
        resolved.officeRecord.id
      );
      if (!granted.includes(mirror.module)) {
        return errorResponse(
          403,
          "MODULE_NOT_GRANTED",
          `The "${mirror.module}" module is not granted to this office`
        );
      }

      if (route === "GET /roles/permissions") {
        return HttpResponse.json(currentMockControls().empty ? [] : officeRolePermissions());
      }

      url.pathname = url.pathname.replace("/api/v1/platform/tenants/", "/api/v1/tenants/");
      const body = request.method === "GET" ? undefined : await request.clone().text();
      const forwarded = new Request(url, {
        method: request.method,
        headers: request.headers,
        body: body || undefined,
      });
      return (
        (await getResponse([...mirror.handlers], forwarded)) ??
        errorResponse(404, "NOT_FOUND", `No mock route for ${route}`)
      );
    }
  ),
];
