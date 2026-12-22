import { http } from "msw";
import { getMockDb } from "../db";
import { errorResponse } from "../http";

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

/** Tenant-side routes under an office: their handlers check the tenant permission instead. */
const TENANT_SIDE_ROUTE = /\/offices\/[^/]+\/(owner|ownership\/transfer|assignable-roles|tenant-members)$/;

export const officeMembershipHandlers = [
  http.all("*/api/v1/tenants/:tenantId/offices/:officeId/*", ({ params, request }) =>
    TENANT_SIDE_ROUTE.test(new URL(request.url).pathname)
      ? undefined
      : refuseNonMember(params.officeId)
  ),
  http.all("*/api/v1/offices/:officeId/*", ({ params }) => refuseNonMember(params.officeId)),
];
