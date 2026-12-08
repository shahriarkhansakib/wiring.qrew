import { HttpResponse, http } from "msw";
import type { OfficeConfiguredPagesDto } from "@/contracts";
import { getMockDb } from "../db";
import { resolveOffice } from "../office-state";

const CONFIG_BASE = "*/api/v1/offices/:officeId/config";

/**
 * `GET /api/v1/offices/:officeId/config`.
 * Serves the office's **published** configuration (`db.getOfficeWorkspaceConfig`),
 * never an unpublished draft.
 */
export const officeConfigHandlers = [
  http.get(CONFIG_BASE, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const { officeId } = resolved.state;
    const workspace = db.getOfficeWorkspaceConfig(officeId);
    const payload: OfficeConfiguredPagesDto = {
      officeId,
      pages: {
        files: workspace.pages.files?.fields ?? [],
        customers: workspace.pages.customers?.fields ?? [],
        staffs: workspace.pages.staffs?.fields ?? [],
      },
    };
    return HttpResponse.json(payload);
  }),
];
