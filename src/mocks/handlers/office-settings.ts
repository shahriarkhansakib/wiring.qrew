import { HttpResponse, http } from "msw";
import {
  OFFICE_ERROR_CODES as CODES,
  UpdateOfficeSettingsRequestSchema,
  type OfficeSettingsDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { errorResponse, validationErrorResponse } from "../http";
import {
  hasOfficeMoneyRecords,
  nowIso,
  parseJsonBody,
  resolveOffice,
  type OfficeMockState,
} from "../office-state";

const SETTINGS_PATH = "*/api/v1/offices/:officeId/settings";

function toOfficeSettingsDto(state: OfficeMockState): OfficeSettingsDto {
  return {
    officeId: state.officeId,
    currency: state.currency,
    updatedAt: state.settingsUpdatedAt,
  };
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
    for (const wallet of state.wallets) {
      wallet.currency = nextCurrency;
      wallet.updatedAt = now;
    }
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
];
