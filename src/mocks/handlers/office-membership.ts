import { http } from "msw";
import type { OfficeModuleKey } from "@/contracts";
import { getMockDb } from "../db";
import { errorResponse } from "../http";
import { getEnabledOfficeModuleKeys } from "../office-modules-state";

/**
 * ADR-0011: every office route needs an active assignment to that office; a tenant role never
 * opens one. Runs before the office handlers and hands the request on when allowed. The Platform
 * Owner / Admin demo personas pass (they open every workspace in the mock).
 */
function refuseNonMember(officeId: unknown) {
  const db = getMockDb();
  const user = db.getCurrentUser();
  if (user.platformRole === "Platform Owner" || user.platformRole === "Platform Admin") {
    return undefined;
  }
  const office = db.getOfficeById(String(officeId));
  // An unknown office is left to the handler, which answers 404.
  if (!office) return undefined;
  const membership = db.data.tenantMembers.find(
    (m) => m.tenantId === office.tenantId && m.userId === user.id
  );
  const assigned = db.data.officeStaff.some(
    (s) => s.officeId === office.id && s.userId === user.id && s.status === "Active"
  );
  if (assigned && (!membership || membership.status === "Active")) return undefined;
  return errorResponse(403, "FORBIDDEN", "You are not a member of this office");
}

/** Qrew's office routes by the module they need; the first match wins. */
const ROUTE_MODULES: ReadonlyArray<readonly [RegExp, OfficeModuleKey]> = [
  [/\/commerce\/(stock|variants\/[^/]+\/stock)(\/|$)/, "inventory"],
  [/\/commerce\/(products|variants)(\/|$)/, "products"],
  [/\/commerce\/customers(\/|$)/, "clients"],
  [/\/commerce\/orders(\/|$)/, "orders"],
  [/\/(files|modules\/ops_files\/(workflow|stages|transitions))(\/|$)/, "ops_files"],
  [/\/finances(\/|$)/, "finances"],
  [/\/(wallets|requisitions)(\/|$)/, "wallets"],
  [/\/(expenses|expense-categories)(\/|$)/, "expenses"],
  [/\/invoice-templates(\/|$)/, "invoice_templates"],
  [/\/invoices(\/|$)/, "invoices"],
];
/** Lists other pages pick from stay readable; only changing them needs the module. */
const WRITE_ROUTE_MODULES: ReadonlyArray<readonly [RegExp, OfficeModuleKey]> = [
  [/\/roles(\/|$)/, "roles"],
  [/\/members(\/|$)/, "members"],
  [/\/invitations(\/|$)/, "members"],
];

/** `403 MODULE_DISABLED` when the office may not use the module behind the route. */
function refuseDisabledModule(request: Request, params: { tenantId?: unknown; officeId?: unknown }) {
  const db = getMockDb();
  const office = db.getOfficeById(String(params.officeId));
  if (!office || office.tenantId !== params.tenantId) return undefined;
  const path = new URL(request.url).pathname.split(`/offices/${office.id}`)[1] ?? "";
  const candidates =
    request.method === "GET" ? ROUTE_MODULES : [...ROUTE_MODULES, ...WRITE_ROUTE_MODULES];
  // Invoice staff pick a template from the list, so it needs only `invoices` (Qrew#84).
  const isTemplateList = request.method === "GET" && /^\/invoice-templates\/?$/.test(path);
  const moduleKey = isTemplateList ? "invoices" : candidates.find(([pattern]) => pattern.test(path))?.[1];
  if (!moduleKey || getEnabledOfficeModuleKeys(db, office.tenantId, office.id).includes(moduleKey)) {
    return undefined;
  }
  return errorResponse(403, "MODULE_DISABLED", `The "${moduleKey}" module is not enabled for this office`);
}

/** Tenant-side routes under an office: their handlers check the tenant permission instead. */
const TENANT_SIDE_ROUTE = /\/offices\/[^/]+\/(owner|ownership\/transfer|assignable-roles|tenant-members)$/;

export const officeMembershipHandlers = [
  http.all(
    "*/api/v1/tenants/:tenantId/offices/:officeId/*",
    ({ params, request }) =>
      TENANT_SIDE_ROUTE.test(new URL(request.url).pathname)
        ? undefined
        : refuseNonMember(params.officeId) ?? refuseDisabledModule(request, params)
  ),
  http.all("*/api/v1/offices/:officeId/*", ({ params }) => refuseNonMember(params.officeId)),
];
