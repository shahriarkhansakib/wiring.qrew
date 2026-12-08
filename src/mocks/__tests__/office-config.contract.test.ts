import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  OFFICE_ERROR_CODES,
  OfficeConfiguredPagesDtoSchema,
} from "@/contracts";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Office Config MSW contract", () => {
  it("returns persisted per-office configured fields for files, customers, and staffs", async () => {
    const store = getStore();
    const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
    if (!office) throw new Error("Expected at least one seeded office");

    const current = store.getOfficeWorkspaceConfig(office.id);
    store.saveOfficeWorkspaceConfig(office.id, {
      ...current,
      pages: {
        ...current.pages,
        files: {
          ...current.pages.files,
          fields: [
            ...current.pages.files.fields,
            {
              key: "vesselImo",
              label: "Vessel IMO",
              type: "text",
              required: true,
              showInTable: true,
              showInForm: true,
              showInDetails: true,
            },
          ],
        },
      },
    });

    const res = OfficeConfiguredPagesDtoSchema.parse(await api.office.config.get(office.id));
    expect(res.officeId).toBe(office.id);
    expect(res.pages.files.some((f) => f.key === "vesselImo" && f.required)).toBe(true);
    expect(res.pages.customers.length).toBeGreaterThan(0);
    expect(res.pages.staffs.length).toBeGreaterThan(0);
  });

  it("returns empty arrays (not missing keys) when an office has no configured fields for a page", async () => {
    const store = getStore();
    const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
    if (!office) throw new Error("Expected at least one seeded office");

    const current = store.getOfficeWorkspaceConfig(office.id);
    store.saveOfficeWorkspaceConfig(office.id, {
      ...current,
      pages: {
        ...current.pages,
        files: { ...current.pages.files, fields: [] },
        customers: { ...current.pages.customers, fields: [] },
        staffs: { ...current.pages.staffs, fields: [] },
      },
    });

    const res = OfficeConfiguredPagesDtoSchema.parse(await api.office.config.get(office.id));
    expect(res.pages.files).toEqual([]);
    expect(res.pages.customers).toEqual([]);
    expect(res.pages.staffs).toEqual([]);
  });

  it("returns 422 VALIDATION_ERROR for malformed officeId and 404 OFFICE_NOT_FOUND for unknown officeId", async () => {
    const malformed = await rawRequest("/offices/not-a-uuid/config");
    expect(malformed.status).toBe(422);
    expect(ApiErrorSchema.parse(malformed.body).error.code).toBe("VALIDATION_ERROR");

    const res = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/config`);
    expect(res.status).toBe(404);
    expect(ApiErrorSchema.parse(res.body).error.code).toBe(OFFICE_ERROR_CODES.officeNotFound);
  });
});
