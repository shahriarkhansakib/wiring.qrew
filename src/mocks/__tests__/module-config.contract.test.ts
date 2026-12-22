import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  EffectiveOfficeLabelsDtoSchema,
  FieldDefinitionDtoSchema,
  OfficeModuleConfigDtoSchema,
  TenantInterfaceLabelsDtoSchema,
  TenantLabelsDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Module Config & Labels MSW contract", () => {
  describe("happy paths", () => {
    it("reads and updates tenant labels and structure words from platform side without inheriting into office labels", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const initial = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.getPlatformTenantLabels(SEED_IDS.tenant.sst)
      );
      expect(initial.version).toBe(0);
      expect(initial.updatedAt).toBeNull();
      expect(initial.updatedBy).toBeNull();
      expect(initial.labels).toEqual({});
      expect(initial.terms).toEqual({});

      const updated = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
          expectedVersion: 0,
          labels: {
            clients: { nav: "Partners", singular: "Partner", plural: "Partners" },
            orders: { nav: "Jobs" },
          },
          terms: {
            office: { singular: "Branch", plural: "Branches" },
          },
        })
      );
      expect(updated.version).toBe(1);
      expect(updated.updatedAt).not.toBeNull();
      expect(updated.updatedBy).toBe(SEED_IDS.user.sakib);
      expect(updated.labels.clients?.nav).toBe("Partners");
      expect(updated.terms.office).toEqual({ singular: "Branch", plural: "Branches" });

      const tenantInterface = TenantInterfaceLabelsDtoSchema.parse(
        await api.moduleConfig.getTenantInterfaceLabels(SEED_IDS.tenant.sst)
      );
      expect(tenantInterface.labels.clients?.nav).toBe("Partners");
      expect(tenantInterface.labels.orders?.nav).toBe("Jobs");
      expect(tenantInterface.labels.products?.nav).toBe("Products");
      expect(tenantInterface.terms).toEqual({
        tenant: { singular: "Tenant", plural: "Tenants" },
        office: { singular: "Branch", plural: "Branches" },
        member: { singular: "Member", plural: "Members" },
      });

      const officeLabels = EffectiveOfficeLabelsDtoSchema.parse(
        await api.moduleConfig.getOfficeEffectiveLabels(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong
        )
      );
      // No inheritance: office without its own overrides stays on Qrew defaults, while receiving structure words.
      expect(officeLabels.labels.clients?.nav).toBe("Clients");
      expect(officeLabels.labels.orders?.nav).toBe("Orders");
      expect(officeLabels.labels.products?.nav).toBe("Products");
      expect(officeLabels.terms.office).toEqual({ singular: "Branch", plural: "Branches" });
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
      expect(effective.labels.orders?.nav).toBe("Shipments");
      expect(effective.labels.orders?.["status.pending"]).toBe("Queued");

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

    it("supports platform field-definition mirror CRUD", async () => {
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
    });
  });

  describe("edge cases", () => {
    it("clears office overrides back to Qrew defaults (no tenant fallback) and preserves or clears structure words", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
        expectedVersion: 0,
        labels: { clients: { nav: "Accounts" } },
        terms: { office: { singular: "Branch", plural: "Branches" } },
      });

      // Omitting `terms` preserves existing structure words.
      const v2 = await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
        expectedVersion: 1,
        labels: { clients: { nav: "Accounts" } },
      });
      expect(v2.terms.office).toEqual({ singular: "Branch", plural: "Branches" });

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "clients",
        { expectedVersion: 0, config: { labels: { nav: "Partners" } } },
        "office"
      );

      let effective = await api.moduleConfig.getOfficeEffectiveLabels(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(effective.labels.clients?.nav).toBe("Partners");

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "clients",
        { expectedVersion: 1, config: {} },
        "office"
      );

      effective = await api.moduleConfig.getOfficeEffectiveLabels(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong
      );
      expect(effective.labels.clients?.nav).toBe("Clients");

      // Passing empty `terms: {}` resets structure words back to defaults.
      await api.moduleConfig.updatePlatformTenantLabels(SEED_IDS.tenant.sst, {
        expectedVersion: 2,
        labels: {},
        terms: {},
      });
      const resetInterface = await api.moduleConfig.getTenantInterfaceLabels(SEED_IDS.tenant.sst);
      expect(resetInterface.terms.office).toEqual({ singular: "Office", plural: "Offices" });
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

    it("returns 404 on removed label/terms routes, 400 on bad JSON, 404 on unknown module, 422 on invalid config, and 403 for non-platform user", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const removedTermsRes = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/terms`);
      expect(removedTermsRes.status).toBe(404);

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
