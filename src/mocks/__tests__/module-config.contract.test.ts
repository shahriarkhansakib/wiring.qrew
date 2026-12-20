import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  EffectiveOfficeLabelsDtoSchema,
  FieldDefinitionDtoSchema,
  OfficeModuleConfigDtoSchema,
  TenantLabelsDtoSchema,
  TenantVocabularyDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Module Config & Labels MSW contract", () => {
  describe("happy paths", () => {
    it("reads and updates per-module tenant labels from platform side (version starts at 0) and resolves effective labels", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const initial = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.getPlatformTenantLabels(SEED_IDS.tenant.sst)
      );
      expect(initial.version).toBe(0);
      expect(initial.updatedAt).toBeNull();
      expect(initial.updatedBy).toBeNull();
      expect(initial.labels).toEqual({});

      const updated = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
          expectedVersion: 0,
          labels: {
            customers: { nav: "Clients", singular: "Client", plural: "Clients" },
            orders: { nav: "Jobs" },
          },
        })
      );
      expect(updated.version).toBe(1);
      expect(updated.updatedAt).not.toBeNull();
      expect(updated.updatedBy).toBe(SEED_IDS.user.sakib);
      expect(updated.labels.customers?.nav).toBe("Clients");

      const officeLabels = EffectiveOfficeLabelsDtoSchema.parse(
        await api.moduleConfig.getOfficeEffectiveLabels(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong
        )
      );
      expect(officeLabels.labels.customers.nav).toBe("Clients");
      expect(officeLabels.labels.orders.nav).toBe("Jobs");
      expect(officeLabels.labels.products.nav).toBe("Products");
    });

    it("reads and updates orders, inventory, and customers module config (office > tenant > defaults)", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const ordersInitial = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.getOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "orders",
          "office"
        )
      );
      expect(ordersInitial.version).toBe(0);
      expect(ordersInitial.config).toEqual({});
      expect(ordersInitial.updatedAt).toBeNull();
      expect(ordersInitial.updatedBy).toBeNull();

      const ordersUpdated = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "orders",
          {
            expectedVersion: 0,
            config: {
              labels: {
                nav: "Shipments",
                singular: "Shipment",
                plural: "Shipments",
                "status.pending": "Queued",
                "status.delivered": "Completed",
              },
              numbering: { prefix: "SHP-" },
              defaultDeliveryFeeMinor: 12000,
            },
          },
          "platform"
        )
      );
      expect(ordersUpdated.version).toBe(1);
      expect(ordersUpdated.updatedBy).toBe(SEED_IDS.user.sakib);
      expect(ordersUpdated.config).toEqual({
        labels: {
          nav: "Shipments",
          singular: "Shipment",
          plural: "Shipments",
          "status.pending": "Queued",
          "status.delivered": "Completed",
        },
        numbering: { prefix: "SHP-" },
        defaultDeliveryFeeMinor: 12000,
      });

      const effective = EffectiveOfficeLabelsDtoSchema.parse(
        await api.moduleConfig.getOfficeEffectiveLabels(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong
        )
      );
      expect(effective.labels.orders.nav).toBe("Shipments");
      expect(effective.labels.orders["status.pending"]).toBe("Queued");

      const inventoryUpdated = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "inventory",
          {
            expectedVersion: 0,
            config: { defaultLowStockThreshold: 25 },
          },
          "office"
        )
      );
      expect(inventoryUpdated.version).toBe(1);
      expect(inventoryUpdated.config).toEqual({ defaultLowStockThreshold: 25 });
    });

    it("supports platform field-definition mirror CRUD and mock-only tenant vocabulary", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const created = FieldDefinitionDtoSchema.parse(
        await api.moduleConfig.createPlatformFieldDefinition(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          {
            entity: "customer",
            key: "vip_tier",
            label: "VIP Tier",
            type: "select",
            required: false,
            options: ["Silver", "Gold"],
            sortOrder: 10,
          }
        )
      );
      expect(created.key).toBe("vip_tier");

      const retired = FieldDefinitionDtoSchema.parse(
        await api.moduleConfig.retirePlatformFieldDefinition(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          created.id
        )
      );
      expect(retired.retiredAt).not.toBeNull();

      const vocabInitial = TenantVocabularyDtoSchema.parse(
        await api.moduleConfig.getTenantVocabulary(SEED_IDS.tenant.sst, "platform")
      );
      expect(vocabInitial.version).toBe(0);
      expect(vocabInitial.updatedAt).toBeNull();

      const vocabUpdated = TenantVocabularyDtoSchema.parse(
        await api.moduleConfig.updatePlatformTenantVocabulary(SEED_IDS.tenant.sst, {
          expectedVersion: 0,
          terms: { office: "branch", offices: "branches" },
        })
      );
      expect(vocabUpdated.version).toBe(1);
      expect(vocabUpdated.effectiveTerms.offices).toBe("branches");
    });
  });

  describe("edge cases", () => {
    it("clears office overrides back to tenant/Qrew defaults when config is empty", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
        expectedVersion: 0,
        labels: { customers: { nav: "Accounts" } },
      });

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "customers",
        { expectedVersion: 0, config: { labels: { nav: "Clients" } } },
        "office"
      );

      let effective = await api.moduleConfig.getOfficeEffectiveLabels(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(effective.labels.customers.nav).toBe("Clients");

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "customers",
        { expectedVersion: 1, config: {} },
        "office"
      );

      effective = await api.moduleConfig.getOfficeEffectiveLabels(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(effective.labels.customers.nav).toBe("Accounts");
    });
  });

  describe("error cases", () => {
    it("returns 409 CONFIG_VERSION_CONFLICT on stale expectedVersion", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "inventory",
        { expectedVersion: 0, config: { defaultLowStockThreshold: 15 } },
        "office"
      );

      await expect(
        api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "inventory",
          { expectedVersion: 0, config: { defaultLowStockThreshold: 30 } },
          "office"
        )
      ).rejects.toMatchObject({ status: 409, code: "CONFIG_VERSION_CONFLICT" });
    });

    it("returns 404 on removed label GET routes, 400 on bad JSON, 404 on unknown module, 422 on invalid config, and 403 for non-platform user", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const removedTenantLabelsRes = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/labels`);
      expect(removedTenantLabelsRes.status).toBe(404);

      const removedPlatformOfficeLabelsRes = await rawRequest(
        `/platform/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/labels`
      );
      expect(removedPlatformOfficeLabelsRes.status).toBe(404);

      const badJsonRes = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/orders/config`,
        { method: "PUT", rawBody: "{bad" }
      );
      expect(badJsonRes.status).toBe(400);
      ApiErrorSchema.parse(badJsonRes.body);

      const unknownModRes = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/modules/nonexistent/config`
      );
      expect(unknownModRes.status).toBe(404);
      ApiErrorSchema.parse(unknownModRes.body);

      try {
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "orders",
          {
            expectedVersion: 0,
            config: { numbering: { prefix: "BAD PREFIX!" }, defaultDeliveryFeeMinor: -5 },
          },
          "office"
        );
        expect.unreachable("Should fail validation");
      } catch (err) {
        expect(isApiError(err)).toBe(true);
        if (isApiError(err)) {
          expect(err.status).toBe(422);
        }
      }

      store.setCurrentUser(SEED_IDS.user.rafiq);
      await expect(
        api.moduleConfig.getPlatformTenantLabels(SEED_IDS.tenant.sst)
      ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    });
  });
});
