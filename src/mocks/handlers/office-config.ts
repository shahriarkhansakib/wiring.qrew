import { HttpResponse, http } from "msw";
import {
  ClearRenamedOfficeFieldsRequestSchema,
  type ClearRenamedOfficeFieldsResponse,
  type OfficeConfiguredFields,
  type OfficeConfiguredPagesDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { validationErrorResponse } from "../http";
import { nowIso, parseJsonBody, resolveOffice } from "../office-state";

const CONFIG_BASE = "*/api/v1/offices/:officeId/config";

function clearFieldKeysFromRecords(
  records: Array<{ fields: OfficeConfiguredFields; updatedAt: string }>,
  fieldKeys: string[],
  timestamp: string
): number {
  let clearedCount = 0;
  for (const record of records) {
    let changed = false;
    for (const key of fieldKeys) {
      if (Object.prototype.hasOwnProperty.call(record.fields, key)) {
        delete record.fields[key];
        changed = true;
      }
    }
    if (changed) {
      record.updatedAt = timestamp;
      clearedCount += 1;
    }
  }
  return clearedCount;
}

/**
 * `GET /api/v1/offices/:officeId/config` and
 * `POST /api/v1/offices/:officeId/config/clear-renamed-fields`.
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
      mode: workspace.mode,
      pages: {
        files: workspace.pages.files?.fields ?? [],
        customers: workspace.pages.customers?.fields ?? [],
        staffs: workspace.pages.staffs?.fields ?? [],
        products: workspace.pages.products?.fields ?? [],
        suppliers: workspace.pages.suppliers?.fields ?? [],
        orders: workspace.pages.orders?.fields ?? [],
      },
    };
    return HttpResponse.json(payload);
  }),

  http.post(`${CONFIG_BASE}/clear-renamed-fields`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ClearRenamedOfficeFieldsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { pageId, fieldKeys } = parsedBody.data;
    const timestamp = nowIso();
    let clearedCount = 0;
    if (pageId === "files") {
      clearedCount = clearFieldKeysFromRecords(resolved.state.files, fieldKeys, timestamp);
    } else if (pageId === "customers") {
      clearedCount =
        clearFieldKeysFromRecords(resolved.state.clients, fieldKeys, timestamp) +
        clearFieldKeysFromRecords(resolved.state.ecommerce.customers, fieldKeys, timestamp);
    } else if (pageId === "staffs") {
      clearedCount = clearFieldKeysFromRecords(resolved.state.staffs, fieldKeys, timestamp);
    } else if (pageId === "products") {
      clearedCount = clearFieldKeysFromRecords(
        resolved.state.ecommerce.products,
        fieldKeys,
        timestamp
      );
    } else if (pageId === "suppliers") {
      clearedCount = clearFieldKeysFromRecords(
        resolved.state.ecommerce.suppliers,
        fieldKeys,
        timestamp
      );
    } else if (pageId === "orders") {
      clearedCount = clearFieldKeysFromRecords(
        resolved.state.ecommerce.orders,
        fieldKeys,
        timestamp
      );
    }
    if (clearedCount > 0) {
      notifyMockDbChanged();
    }

    const payload: ClearRenamedOfficeFieldsResponse = { clearedCount };
    return HttpResponse.json(payload);
  }),
];
