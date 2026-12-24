import { describe, expect, it } from "vitest";
import { api } from "@/api";
import {
  ApiErrorSchema,
  ClearRenamedOfficeFieldsResponseSchema,
  OFFICE_ERROR_CODES,
  OfficeConfigPreviewDtoSchema,
  OfficeConfigWorkspaceDtoSchema,
  OfficeConfiguredPagesDtoSchema,
  OfficeLifecycleStatusSchema,
  OfficeSettingsDtoSchema,
  PublishOfficeConfigResponseSchema,
} from "@/contracts";
import { DEFAULT_OFFICE_CURRENCY } from "../office-state";
import { resolveOffice } from "../office-state";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

function getFirstOfficeId() {
  const store = getStore();
  const office = store.getTenants().flatMap((t) => store.getOfficesByTenant(t.id))[0];
  if (!office) throw new Error("Expected at least one seeded office");
  return office.id;
}

function clearMoneyRecords(officeId: string) {
  const resolved = resolveOffice(getStore(), { officeId });
  if ("response" in resolved) throw new Error("Expected resolved office state");
  const { state } = resolved;
  state.requisitions = [];
  state.expenses = [];
  state.transactions = [];
  state.ecommerce.products = [];
  state.ecommerce.orders = [];
  for (const wallet of state.wallets) wallet.balanceMinor = 0;
  for (const staff of state.staffs) staff.walletBalanceMinor = 0;
  return state;
}

describe("Office Config MSW contract", () => {
  describe("happy paths", () => {
    it("returns persisted per-office configured fields for files, customers, and staffs", async () => {
      const store = getStore();
      const officeId = getFirstOfficeId();

      const current = store.getOfficeWorkspaceConfig(officeId);
      store.saveOfficeWorkspaceConfig(officeId, {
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

      const res = OfficeConfiguredPagesDtoSchema.parse(await api.office.config.get(officeId));
      expect(res.officeId).toBe(officeId);
      expect(res.pages.files.some((f) => f.key === "vesselImo" && f.required)).toBe(true);
      expect(res.pages.customers.length).toBeGreaterThan(0);
      expect(res.pages.staffs.length).toBeGreaterThan(0);
      expect(Array.isArray(res.pages.products)).toBe(true);
      expect(Array.isArray(res.pages.suppliers)).toBe(true);
      expect(Array.isArray(res.pages.orders)).toBe(true);
    });

    it("loads workspace config, saves a draft without altering published GET /config, previews, and publishes", async () => {
      const officeId = getFirstOfficeId();

      const initial = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.workspace(officeId)
      );
      expect(initial.status).toBe("published");
      expect(initial.draft).toBeNull();
      expect(initial.version).toBe(1);
      expect(OfficeLifecycleStatusSchema.safeParse(initial.office.status).success).toBe(true);

      const filesPage = structuredClone(initial.published.pages.files);
      filesPage.title = "Operations Dossiers";
      filesPage.fields.push({
        key: "customPortRef",
        label: "Port Reference",
        type: "text",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
        isSystem: false,
      });

      const drafted = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.saveDraft(officeId, {
          mode: "standard",
          currencyCode: initial.published.currencyCode,
          facility: { code: "CTG-99" },
          pageId: "files",
          page: filesPage,
          expectedVersion: initial.version,
        })
      );
      expect(drafted.status).toBe("draft");
      expect(drafted.version).toBe(2);
      expect(drafted.draft?.pages.files.title).toBe("Operations Dossiers");
      expect(drafted.facilityDraft?.code).toBe("CTG-99");

      // Published GET /config must NOT expose unpublished draft fields
      const publishedBefore = OfficeConfiguredPagesDtoSchema.parse(
        await api.office.config.get(officeId)
      );
      expect(publishedBefore.pages.files.some((f) => f.key === "customPortRef")).toBe(false);

      const preview = OfficeConfigPreviewDtoSchema.parse(
        await api.office.config.preview(officeId)
      );
      expect(preview.hasDraft).toBe(true);
      expect(preview.changedPages).toContain("files");
      expect(preview.effectiveFacility.code).toBe("CTG-99");

      const publishedRes = PublishOfficeConfigResponseSchema.parse(
        await api.office.config.publish(officeId, { expectedVersion: drafted.version })
      );
      expect(publishedRes.workspace.status).toBe("published");
      expect(publishedRes.workspace.draft).toBeNull();
      expect(publishedRes.workspace.published.pages.files.title).toBe("Operations Dossiers");
      expect(publishedRes.workspace.facility.code).toBe("CTG-99");

      const publishedAfter = OfficeConfiguredPagesDtoSchema.parse(
        await api.office.config.get(officeId)
      );
      expect(publishedAfter.pages.files.some((f) => f.key === "customPortRef")).toBe(true);
    });

    it("publishes renamed fields with confirmation and clears stored record values", async () => {
      const officeId = getFirstOfficeId();

      const initial = await api.office.config.workspace(officeId);
      const customersPage = structuredClone(initial.published.pages.customers);
      customersPage.fields.push({
        key: "legacyTag",
        label: "Legacy Tag",
        type: "text",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
        isSystem: false,
      });

      const added = await api.office.config.publish(officeId, {
        pageId: "customers",
        page: customersPage,
      });

      const clients = await api.office.clients.list(officeId);
      const targetClient = clients.items.find((c) => c.lifecycleStatus === "active");
      if (!targetClient) throw new Error("Expected at least one active seeded client");

      await api.office.clients.update(officeId, targetClient.id, {
        fields: { legacyTag: "old-value" },
      });

      const renamedPage = structuredClone(added.workspace.published.pages.customers);
      renamedPage.fields = renamedPage.fields.map((f) =>
        f.key === "legacyTag" ? { ...f, label: "Segment Label" } : f
      );

      const res = PublishOfficeConfigResponseSchema.parse(
        await api.office.config.publish(officeId, {
          pageId: "customers",
          page: renamedPage,
          confirmClearRenamedFields: true,
        })
      );
      expect(res.clearedFieldsCount).toBeGreaterThanOrEqual(1);

      const refreshedClients = await api.office.clients.list(officeId);
      const updated = refreshedClients.items.find((c) => c.id === targetClient.id);
      expect(updated?.fields.legacyTag).toBeUndefined();
    });

    it("syncs currencyCode to /settings on publish and reset when no money records exist", async () => {
      const officeId = getFirstOfficeId();
      clearMoneyRecords(officeId);

      const initial = await api.office.config.workspace(officeId);
      const drafted = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.saveDraft(officeId, {
          currencyCode: "EUR",
          expectedVersion: initial.version,
        })
      );
      expect(drafted.draft?.currencyCode).toBe("EUR");

      // Draft alone must not mutate /settings currency before publish
      const settingsBefore = OfficeSettingsDtoSchema.parse(await api.office.settings.get(officeId));
      expect(settingsBefore.currency).toBe(DEFAULT_OFFICE_CURRENCY);

      const published = PublishOfficeConfigResponseSchema.parse(
        await api.office.config.publish(officeId, { expectedVersion: drafted.version })
      );
      expect(published.workspace.published.currencyCode).toBe("EUR");

      const settingsAfterPublish = OfficeSettingsDtoSchema.parse(
        await api.office.settings.get(officeId)
      );
      expect(settingsAfterPublish.currency).toBe("EUR");

      const afterReset = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.reset(officeId, { scope: "all" })
      );
      expect(afterReset.published.currencyCode).toBe(DEFAULT_OFFICE_CURRENCY);

      const settingsAfterReset = OfficeSettingsDtoSchema.parse(
        await api.office.settings.get(officeId)
      );
      expect(settingsAfterReset.currency).toBe(DEFAULT_OFFICE_CURRENCY);
    });

    it("resets draft, single page, and full workspace config", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);

      const drafted = await api.office.config.saveDraft(officeId, {
        mode: "standard",
        expectedVersion: initial.version,
      });
      expect(drafted.status).toBe("draft");

      const afterDiscard = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.reset(officeId, {
          scope: "draft",
          expectedVersion: drafted.version,
        })
      );
      expect(afterDiscard.status).toBe("published");
      expect(afterDiscard.draft).toBeNull();

      const customFiles = structuredClone(afterDiscard.published.pages.files);
      customFiles.title = "Custom Files Title";
      const publishedCustom = await api.office.config.publish(officeId, {
        pageId: "files",
        page: customFiles,
      });
      expect(publishedCustom.workspace.published.pages.files.title).toBe("Custom Files Title");

      const afterPageReset = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.reset(officeId, {
          scope: "page",
          pageId: "files",
        })
      );
      expect(afterPageReset.published.pages.files.title).toBe("Files");

      const afterAllReset = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.reset(officeId, { scope: "all" })
      );
      expect(afterAllReset.status).toBe("published");
    });

    it("clears renamed field keys via clear-renamed-fields endpoint", async () => {
      const store = getStore();
      const officeId = getFirstOfficeId();

      const current = store.getOfficeWorkspaceConfig(officeId);
      store.saveOfficeWorkspaceConfig(officeId, {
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

      const initialClients = await api.office.clients.list(officeId);
      const targetClient = initialClients.items.find((c) => c.lifecycleStatus === "active");
      if (!targetClient) throw new Error("Expected at least one active seeded client");

      await api.office.clients.update(officeId, targetClient.id, {
        fields: { legacyTag: "old-tag", keepTag: "stay" },
      });

      const res = ClearRenamedOfficeFieldsResponseSchema.parse(
        await api.office.config.clearRenamedFields(officeId, {
          pageId: "customers",
          fieldKeys: ["legacyTag"],
        })
      );
      expect(res.clearedCount).toBeGreaterThanOrEqual(1);

      const clients = await api.office.clients.list(officeId);
      const updated = clients.items.find((c) => c.id === targetClient.id);
      expect(updated?.fields.legacyTag).toBeUndefined();
      expect(updated?.fields.keepTag).toBe("stay");
    });
  });

  describe("edge cases", () => {
    it("allows saving draft with unchanged currencyCode even when money records exist", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);
      const res = OfficeConfigWorkspaceDtoSchema.parse(
        await api.office.config.saveDraft(officeId, {
          currencyCode: initial.published.currencyCode,
          expectedVersion: initial.version,
        })
      );
      expect(res.draft?.currencyCode).toBe(initial.published.currencyCode);
    });

    it("returns empty arrays (not missing keys) when an office has no configured fields for a page", async () => {
      const store = getStore();
      const officeId = getFirstOfficeId();

      const current = store.getOfficeWorkspaceConfig(officeId);
      store.saveOfficeWorkspaceConfig(officeId, {
        ...current,
        pages: {
          ...current.pages,
          files: { ...current.pages.files, fields: [] },
          customers: { ...current.pages.customers, fields: [] },
          staffs: { ...current.pages.staffs, fields: [] },
        },
      });

      const res = OfficeConfiguredPagesDtoSchema.parse(await api.office.config.get(officeId));
      expect(res.pages.files).toEqual([]);
      expect(res.pages.customers).toEqual([]);
      expect(res.pages.staffs).toEqual([]);
    });

    it("accepts Bangla and Unicode labels in drafts and previews renamed fields", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);
      const filesPage = structuredClone(initial.published.pages.files);
      filesPage.title = "দাপ্তরিক নথি";
      filesPage.fields = filesPage.fields.map((f) =>
        f.key === "billingTerms" ? { ...f, label: "বিলিং শর্তাবলী" } : f
      );

      await api.office.config.saveDraft(officeId, {
        pageId: "files",
        page: filesPage,
      });

      const preview = OfficeConfigPreviewDtoSchema.parse(
        await api.office.config.preview(officeId)
      );
      expect(preview.effective.pages.files.title).toBe("দাপ্তরিক নথি");
      expect(preview.renamedFieldsByPage.files).toEqual([
        { key: "billingTerms", oldLabel: "Billing Terms", newLabel: "বিলিং শর্তাবলী" },
      ]);
    });

    it("returns clearedCount 0 when no records contain the renamed field keys", async () => {
      const officeId = getFirstOfficeId();

      const res = ClearRenamedOfficeFieldsResponseSchema.parse(
        await api.office.config.clearRenamedFields(officeId, {
          pageId: "staffs",
          fieldKeys: ["nonExistentFieldKey"],
        })
      );
      expect(res.clearedCount).toBe(0);
    });
  });

  describe("error cases", () => {
    it("returns 422 VALIDATION_ERROR for malformed officeId and 404 OFFICE_NOT_FOUND for unknown officeId", async () => {
      const malformed = await rawRequest("/offices/not-a-uuid/config");
      expect(malformed.status).toBe(422);
      expect(ApiErrorSchema.parse(malformed.body).error.code).toBe("VALIDATION_ERROR");

      const workspaceUnknown = await rawRequest(`/offices/${UNKNOWN_UUID_V7}/config/workspace`);
      expect(workspaceUnknown.status).toBe(404);
      expect(ApiErrorSchema.parse(workspaceUnknown.body).error.code).toBe(
        OFFICE_ERROR_CODES.officeNotFound
      );
    });

    it("rejects stale expectedVersion with 409 OFFICE_CONFIG_CONFLICT", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);
      await api.office.config.saveDraft(officeId, {
        facility: { code: "CTG-2" },
        expectedVersion: initial.version,
      });

      const staleRes = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: { facility: { code: "CTG-3" }, expectedVersion: initial.version },
      });
      expect(staleRes.status).toBe(409);
      expect(ApiErrorSchema.parse(staleRes.body).error.code).toBe(
        OFFICE_ERROR_CODES.configConflict
      );
    });

    it("requires confirmClearRenamedFields when publishing renamed fields and rejects removing system fields", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);

      const renamedFiles = structuredClone(initial.published.pages.files);
      renamedFiles.fields = renamedFiles.fields.map((f) =>
        f.key === "billingTerms" ? { ...f, label: "Payment Terms" } : f
      );

      const unconfirmed = await rawRequest(`/offices/${officeId}/config/publish`, {
        method: "POST",
        body: { pageId: "files", page: renamedFiles },
      });
      expect(unconfirmed.status).toBe(409);
      expect(ApiErrorSchema.parse(unconfirmed.body).error.code).toBe(
        OFFICE_ERROR_CODES.configRenameConfirmationRequired
      );

      const missingSystem = structuredClone(initial.published.pages.files);
      missingSystem.fields = missingSystem.fields.filter((f) => !f.isSystem);
      const locked = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: { pageId: "files", page: missingSystem },
      });
      expect(locked.status).toBe(409);
      expect(ApiErrorSchema.parse(locked.body).error.code).toBe(
        OFFICE_ERROR_CODES.configSystemFieldLocked
      );
    });

    it("rejects currencyCode changes with 409 OFFICE_CURRENCY_LOCKED when money records exist", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);
      const lockedTarget = initial.published.currencyCode === "EUR" ? "GBP" : "EUR";

      const draftLocked = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: { currencyCode: lockedTarget, expectedVersion: initial.version },
      });
      expect(draftLocked.status).toBe(409);
      expect(ApiErrorSchema.parse(draftLocked.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );

      const publishLocked = await rawRequest(`/offices/${officeId}/config/publish`, {
        method: "POST",
        body: { currencyCode: lockedTarget, expectedVersion: initial.version },
      });
      expect(publishLocked.status).toBe(409);
      expect(ApiErrorSchema.parse(publishLocked.body).error.code).toBe(
        OFFICE_ERROR_CODES.currencyLocked
      );
    });

    it("rejects invalid or unknown currencyCode and disallowed currencySymbol with 422 VALIDATION_ERROR", async () => {
      const officeId = getFirstOfficeId();
      clearMoneyRecords(officeId);

      for (const badBody of [
        { currencyCode: "usd" },
        { currencyCode: "ZZZ" },
        { currencyCode: "US" },
        { currencyCode: "USD", currencySymbol: "$" },
      ]) {
        const draftErr = await rawRequest(`/offices/${officeId}/config/draft`, {
          method: "PUT",
          body: badBody,
        });
        expect(draftErr.status).toBe(422);
        expect(ApiErrorSchema.parse(draftErr.body).error.code).toBe("VALIDATION_ERROR");

        const publishErr = await rawRequest(`/offices/${officeId}/config/publish`, {
          method: "POST",
          body: badBody,
        });
        expect(publishErr.status).toBe(422);
        expect(ApiErrorSchema.parse(publishErr.body).error.code).toBe("VALIDATION_ERROR");
      }
    });

    it("returns 422 VALIDATION_ERROR for duplicate field keys, empty select options, empty draft, or missing pageId on page reset", async () => {
      const officeId = getFirstOfficeId();
      const initial = await api.office.config.workspace(officeId);

      const emptyDraft = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: {},
      });
      expect(emptyDraft.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyDraft.body).error.code).toBe("VALIDATION_ERROR");

      const dupPage = structuredClone(initial.published.pages.files);
      dupPage.fields.push({
        key: "billingTerms",
        label: "Duplicate Key",
        type: "text",
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
        isSystem: false,
      });
      const dupRes = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: { pageId: "files", page: dupPage },
      });
      expect(dupRes.status).toBe(422);
      expect(ApiErrorSchema.parse(dupRes.body).error.code).toBe("VALIDATION_ERROR");

      const badSelectPage = structuredClone(initial.published.pages.files);
      badSelectPage.fields.push({
        key: "emptyDropdown",
        label: "Empty Dropdown",
        type: "select",
        options: [],
        required: false,
        showInTable: true,
        showInForm: true,
        showInDetails: true,
        isSystem: false,
      });
      const selectRes = await rawRequest(`/offices/${officeId}/config/draft`, {
        method: "PUT",
        body: { pageId: "files", page: badSelectPage },
      });
      expect(selectRes.status).toBe(422);
      expect(ApiErrorSchema.parse(selectRes.body).error.code).toBe("VALIDATION_ERROR");

      const badReset = await rawRequest(`/offices/${officeId}/config/reset`, {
        method: "POST",
        body: { scope: "page" },
      });
      expect(badReset.status).toBe(422);
      expect(ApiErrorSchema.parse(badReset.body).error.code).toBe("VALIDATION_ERROR");
    });

    it("returns 422 VALIDATION_ERROR on invalid clear-renamed-fields payload and 404 on unknown officeId", async () => {
      const officeId = getFirstOfficeId();

      const emptyKeys = await rawRequest(`/offices/${officeId}/config/clear-renamed-fields`, {
        method: "POST",
        body: { pageId: "files", fieldKeys: [] },
      });
      expect(emptyKeys.status).toBe(422);
      expect(ApiErrorSchema.parse(emptyKeys.body).error.code).toBe("VALIDATION_ERROR");

      const invalidPage = await rawRequest(`/offices/${officeId}/config/clear-renamed-fields`, {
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
