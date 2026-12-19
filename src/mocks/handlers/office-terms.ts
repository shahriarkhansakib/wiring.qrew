import { HttpResponse, http } from "msw";
import {
  UpdateOfficeTermsRequestSchema,
  type OfficeTermsDto,
  type TermOverridesDto,
} from "@/contracts";
import { getMockDb, notifyMockDbChanged } from "../db";
import { validationErrorResponse } from "../http";
import { nowIso, parseJsonBody, resolveOffice } from "../office-state";

const TERMS_PATH = "*/api/v1/offices/:officeId/terms";

interface StoredTermsState {
  overrides: TermOverridesDto;
  updatedAt: string;
}

const termsByOffice = new Map<string, StoredTermsState>();

function sanitizeOverrides(input: TermOverridesDto): TermOverridesDto {
  const clean: TermOverridesDto = {};
  if (input.tenant) clean.tenant = input.tenant;
  if (input.tenants) clean.tenants = input.tenants;
  if (input.office) clean.office = input.office;
  if (input.offices) clean.offices = input.offices;
  if (input.member) clean.member = input.member;
  if (input.members) clean.members = input.members;
  return clean;
}

function getOrInitTerms(officeId: string): StoredTermsState {
  const existing = termsByOffice.get(officeId);
  if (existing) return existing;
  const initial: StoredTermsState = {
    overrides: {},
    updatedAt: nowIso(),
  };
  termsByOffice.set(officeId, initial);
  return initial;
}

export const officeTermsHandlers = [
  http.get(TERMS_PATH, ({ params }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const office = db.getOfficeById(resolved.state.officeId);
    const stored = getOrInitTerms(resolved.state.officeId);
    const dto: OfficeTermsDto = {
      officeId: resolved.state.officeId,
      tenantId: office?.tenantId ?? resolved.state.officeId,
      overrides: stored.overrides,
      updatedAt: stored.updatedAt,
    };
    return HttpResponse.json(dto);
  }),

  http.patch(TERMS_PATH, async ({ params, request }) => {
    const db = getMockDb();
    const resolved = resolveOffice(db, params);
    if ("response" in resolved) return resolved.response;

    const json = await parseJsonBody(request);
    if ("response" in json) return json.response;

    const parsedBody = UpdateOfficeTermsRequestSchema.safeParse(json.body);
    if (!parsedBody.success) return validationErrorResponse(parsedBody.error);

    const office = db.getOfficeById(resolved.state.officeId);
    const next: StoredTermsState = {
      overrides: sanitizeOverrides(parsedBody.data.overrides),
      updatedAt: nowIso(),
    };
    termsByOffice.set(resolved.state.officeId, next);
    notifyMockDbChanged();

    const dto: OfficeTermsDto = {
      officeId: resolved.state.officeId,
      tenantId: office?.tenantId ?? resolved.state.officeId,
      overrides: next.overrides,
      updatedAt: next.updatedAt,
    };
    return HttpResponse.json(dto);
  }),
];
