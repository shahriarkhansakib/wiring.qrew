import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  ClearRenamedOfficeFieldsResponseSchema,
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
    expect(Array.isArray(res.pages.products)).toBe(true);
    expect(Array.isArray(res.pages.suppliers)).toBe(true);
    expect(Array.isArray(res.pages.orders)).toBe(true);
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

  describe("clear-renamed-fields", () => {
    it("clears renamed field keys from files, customers, and staffs records", async () => {
      const store = getStore();
      const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
      if (!office) throw new Error("Expected at least one seeded office");

      const current = store.getOfficeWorkspaceConfig(office.id);
      store.saveOfficeWorkspaceConfig(office.id, {
        ...current,
        pages: {
          ...current.pages,
          customers: {
            ...current.pages.customers,
            fields: [
              ...current.pages.customers.fields,
              {
                key: "legacyTag",
                label: "Legacy Tag",
                type: "text",
                required: false,
                showInTable: true,
                showInForm: true,
                showInDetails: true,
              },
              {
                key: "keepTag",
                label: "Keep Tag",
                type: "text",
                required: false,
                showInTable: true,
                showInForm: true,
                showInDetails: true,
              },
            ],
          },
        },
      });

      const initialClients = await api.office.clients.list(office.id);
      const targetClient = initialClients.items.find((c) => c.lifecycleStatus === "active");
      if (!targetClient) throw new Error("Expected at least one active seeded client");

      await api.office.clients.update(office.id, targetClient.id, {
        fields: { legacyTag: "old-tag", keepTag: "stay" },
      });

      const res = ClearRenamedOfficeFieldsResponseSchema.parse(
        await api.office.config.clearRenamedFields(office.id, {
          pageId: "customers",
          fieldKeys: ["legacyTag"],
        })
      );
      expect(res.clearedCount).toBeGreaterThanOrEqual(1);

      const clients = await api.office.clients.list(office.id);
      const updated = clients.items.find((c) => c.id === targetClient.id);
      expect(updated?.fields.legacyTag).toBeUndefined();
      expect(updated?.fields.keepTag).toBe("stay");
    });

    it("returns clearedCount 0 when no records contain the renamed field keys", async () => {
      const store = getStore();
      const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
      if (!office) throw new Error("Expected at least one seeded office");

      const res = ClearRenamedOfficeFieldsResponseSchema.parse(
        await api.office.config.clearRenamedFields(office.id, {
          pageId: "staffs",
          fieldKeys: ["nonExistentFieldKey"],
        })
      );
      expect(res.clearedCount).toBe(0);
    });

    it("returns 422 VALIDATION_ERROR on invalid payload and 404 on unknown officeId", async () => {
      const store = getStore();
      const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
      if (!office) throw new Error("Expected at least one seeded office");

      const emptyKeys = await rawRequest(`/offices/${office.id}/config/clear-renamed-fields`, {
        method: "POST",
        body: { pageId: "files", fieldKeys: [] },
      });
      expect(emptyKeys.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyKeys.body).error.code).toBe("VALIDATION_ERROR");

      const invalidPage = await rawRequest(`/offices/${office.id}/config/clear-renamed-fields`, {
        method: "POST",
        body: { pageId: "financials", fieldKeys: ["foo"] },
      });
      expect(invalidPage.status).toBe(422);
      expect(ApiErrorSchema.parse(invalidPage.body).error.code).toBe("VALIDATION_ERROR");

      const notFound = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/config/clear-renamed-fields`, {
        method: "POST",
        body: { pageId: "files", fieldKeys: ["foo"] },
      });
      expect(notFound.status).toBe(404);
      expect(ApiErrorSchema.parse(notFound.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );
    });
  });
});
