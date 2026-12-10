import { HttpResponse, http } from "msw";
import {
  ClearRenamedOfficeFieldsRequestSchema,
  OFFICE_ERROR_CODES,
  PublishOfficeConfigRequestSchema,
  ResetOfficeConfigRequestSchema,
  SaveOfficeConfigDraftRequestSchema,
  type ClearRenamedOfficeFieldsResponse,
  type OfficeClearableFieldPageId,
  type OfficeConfigPreviewDto,
  type OfficeConfigurablePageId,
  type OfficeConfiguredPagesDto,
  type OfficeRenamedFieldSummary,
  type OfficeWorkspaceConfigDto,
  type PublishOfficeConfigResponse,
} from "@/contracts";
import type { OfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import {
  applyOfficeConfigPatch,
  buildOfficeConfigWorkspaceDto,
  CLEARABLE_OFFICE_PAGE_IDS,
  clearRenamedKeysForPage,
  computeChangedPages,
  computeRenamedFieldsByPage,
  readPublishedFacility,
  validateOfficeConfigPatch,
} from "../office-config-helpers";
import { nowIso, parseJsonBody, resolveOffice } from "../office-state";

const CONFIG_BASE = "*/api/v1/offices/:officeId/config";

/**
 * Office Configuration Center & published field config handlers:
 * - `GET /api/v1/offices/:officeId/config` (published fields only)
 * - `GET /api/v1/offices/:officeId/config/workspace` (published + draft + facility)
 * - `GET /api/v1/offices/:officeId/config/preview` (draft diff & renamed fields)
 * - `PUT /api/v1/offices/:officeId/config/draft` (save draft without publishing)
 * - `POST /api/v1/offices/:officeId/config/publish` (promote draft/inline changes + clear renamed field data)
 * - `POST /api/v1/offices/:officeId/config/reset` (discard draft or reset page/all to defaults)
 * - `POST /api/v1/offices/:officeId/config/clear-renamed-fields`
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

  http.get(`${CONFIG_BASE}/workspace`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    return HttpResponse.json(buildOfficeConfigWorkspaceDto(db, resolved.state));
  }),

  http.get(`${CONFIG_BASE}/preview`, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const workspaceDto = buildOfficeConfigWorkspaceDto(db, resolved.state);
    const effective = workspaceDto.draft ?? workspaceDto.published;
    const effectiveFacility = workspaceDto.facilityDraft ?? workspaceDto.facility;

    const payload: OfficeConfigPreviewDto = {
      officeId: resolved.state.officeId,
      hasDraft: Boolean(workspaceDto.draft || workspaceDto.facilityDraft),
      version: workspaceDto.version,
      effective,
      effectiveFacility,
      changedPages: computeChangedPages(workspaceDto.published, effective),
      renamedFieldsByPage: computeRenamedFieldsByPage(workspaceDto.published, effective),
    };
    return HttpResponse.json(payload);
  }),

  http.put(`${CONFIG_BASE}/draft`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = SaveOfficeConfigDraftRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { expectedVersion, ...patch } = parsedBody.data;
    if (expectedVersion !== undefined && expectedVersion !== resolved.state.configVersion) {
      return errorResponse(
        409,
        OFFICE_ERROR_CODES.configConflict,
        "Office configuration was updated elsewhere. Reload and try again."
      );
    }

    const published = structuredClone(
      db.getOfficeWorkspaceConfig(resolved.state.officeId)
    ) as OfficeWorkspaceConfigDto;
    const validationErr = validateOfficeConfigPatch(patch, published, true);
    if (validationErr) return validationErr;

    const baseWs = (resolved.state.configDraft
      ? structuredClone(resolved.state.configDraft)
      : published) as OfficeWorkspaceConfigDto;
    const baseFacility = resolved.state.configFacilityDraft
      ? structuredClone(resolved.state.configFacilityDraft)
      : readPublishedFacility(db, resolved.state.officeId);

    const applied = applyOfficeConfigPatch(baseWs, baseFacility, patch);
    resolved.state.configDraft = applied.workspace as OfficeWorkspaceConfig;
    resolved.state.configFacilityDraft = applied.facility;
    resolved.state.configVersion += 1;
    resolved.state.configUpdatedAt = nowIso();

    return HttpResponse.json(buildOfficeConfigWorkspaceDto(db, resolved.state));
  }),

  http.post(`${CONFIG_BASE}/publish`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = PublishOfficeConfigRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { expectedVersion, confirmClearRenamedFields, ...patch } = parsedBody.data;
    if (expectedVersion !== undefined && expectedVersion !== resolved.state.configVersion) {
      return errorResponse(
        409,
        OFFICE_ERROR_CODES.configConflict,
        "Office configuration was updated elsewhere. Reload and try again."
      );
    }

    const published = structuredClone(
      db.getOfficeWorkspaceConfig(resolved.state.officeId)
    ) as OfficeWorkspaceConfigDto;
    const validationErr = validateOfficeConfigPatch(patch, published, false);
    if (validationErr) return validationErr;

    const baseWs = (resolved.state.configDraft
      ? structuredClone(resolved.state.configDraft)
      : published) as OfficeWorkspaceConfigDto;
    const baseFacility = resolved.state.configFacilityDraft
      ? structuredClone(resolved.state.configFacilityDraft)
      : readPublishedFacility(db, resolved.state.officeId);

    const applied = applyOfficeConfigPatch(baseWs, baseFacility, patch);
    const renamedByPage = computeRenamedFieldsByPage(published, applied.workspace);

    const clearableRenames = (
      Object.entries(renamedByPage) as Array<[OfficeConfigurablePageId, OfficeRenamedFieldSummary[]]>
    ).filter(([pageId, list]) => CLEARABLE_OFFICE_PAGE_IDS.has(pageId) && list.length > 0);

    if (clearableRenames.length > 0 && confirmClearRenamedFields !== true) {
      const details = clearableRenames.flatMap(([pageId, list]) =>
        list.map((r) => ({
          field: `${pageId}.fields.${r.key}`,
          message: `Field "${r.oldLabel}" renamed to "${r.newLabel}"; confirmClearRenamedFields is required to clear existing record values`,
        }))
      );
      return errorResponse(
        409,
        OFFICE_ERROR_CODES.configRenameConfirmationRequired,
        "Renaming fields clears existing record values and requires explicit confirmation.",
        details
      );
    }

    const timestamp = nowIso();
    let clearedFieldsCount = 0;
    for (const [pageId, list] of clearableRenames) {
      clearedFieldsCount += clearRenamedKeysForPage(
        resolved.state,
        pageId as OfficeClearableFieldPageId,
        list.map((item) => item.key),
        timestamp
      );
    }

    db.saveOfficeConfig(resolved.state.officeId, applied.facility);
    db.saveOfficeWorkspaceConfig(
      resolved.state.officeId,
      applied.workspace as OfficeWorkspaceConfig
    );

    resolved.state.configDraft = null;
    resolved.state.configFacilityDraft = null;
    resolved.state.configVersion += 1;
    resolved.state.configUpdatedAt = timestamp;
    resolved.state.configPublishedAt = timestamp;
    notifyMockDbChanged();

    const payload: PublishOfficeConfigResponse = {
      workspace: buildOfficeConfigWorkspaceDto(db, resolved.state),
      clearedFieldsCount,
    };
    return HttpResponse.json(payload);
  }),

  http.post(`${CONFIG_BASE}/reset`, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = ResetOfficeConfigRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const { scope, pageId, expectedVersion } = parsedBody.data;
    if (expectedVersion !== undefined && expectedVersion !== resolved.state.configVersion) {
      return errorResponse(
        409,
        OFFICE_ERROR_CODES.configConflict,
        "Office configuration was updated elsewhere. Reload and try again."
      );
    }

    if (scope === "page" && !pageId) {
      return errorResponse(422, OFFICE_ERROR_CODES.validationError, "Validation failed", [
        { field: "pageId", message: "pageId is required when scope is 'page'" },
      ]);
    }

    const timestamp = nowIso();
    if (scope === "draft") {
      resolved.state.configDraft = null;
      resolved.state.configFacilityDraft = null;
      resolved.state.configVersion += 1;
      resolved.state.configUpdatedAt = timestamp;
      return HttpResponse.json(buildOfficeConfigWorkspaceDto(db, resolved.state));
    }

    db.resetOfficeWorkspaceConfig(
      resolved.state.officeId,
      scope === "page" ? pageId : undefined
    );
    resolved.state.configDraft = null;
    resolved.state.configFacilityDraft = null;
    resolved.state.configVersion += 1;
    resolved.state.configUpdatedAt = timestamp;
    resolved.state.configPublishedAt = timestamp;
    notifyMockDbChanged();

    return HttpResponse.json(buildOfficeConfigWorkspaceDto(db, resolved.state));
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
    const clearedCount = clearRenamedKeysForPage(resolved.state, pageId, fieldKeys, timestamp);
    if (clearedCount > 0) {
      notifyMockDbChanged();
    }

    const payload: ClearRenamedOfficeFieldsResponse = { clearedCount };
    return HttpResponse.json(payload);
  }),
];
