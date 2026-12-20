import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  ApiErrorSchema,
  FieldDefinitionDtoSchema,
  OfficeEffectiveLabelsDtoSchema,
  OfficeModuleConfigDtoSchema,
  TenantLabelsDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

describe("Module Config & Labels MSW contract", () => {
  describe("happy paths", () => {
    it("reads and updates tenant labels from platform side and resolves effective labels", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      const initial = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.getTenantLabels(SEED_IDS.tenant.sst, "platform")
      );
      expect(initial.version).toBe(1);
      expect(initial.effectiveLabels.office).toBe("office");

      const updated = TenantLabelsDtoSchema.parse(
        await api.moduleConfig.updateTenantLabels(
          SEED_IDS.tenant.sst,
          {
            expectedVersion: 1,
            labels: { office: "branch", offices: "branches", member: "agent", members: "agents" },
          },
          "platform"
        )
      );
      expect(updated.version).toBe(2);
      expect(updated.effectiveLabels.office).toBe("branch");
      expect(updated.effectiveLabels.offices).toBe("branches");

      const officeLabels = OfficeEffectiveLabelsDtoSchema.parse(
        await api.moduleConfig.getOfficeEffectiveLabels(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "office"
        )
      );
      expect(officeLabels.tenantLabels.offices).toBe("branches");
      expect(officeLabels.moduleLabels.customers.navLabel).toBe("Customers");
    });

    it("reads and updates orders, inventory, and customers module config in office & platform contexts", async () => {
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
      expect(ordersInitial.settings.numberPrefix).toBe("ORD-");

      const ordersUpdated = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "orders",
          {
            expectedVersion: ordersInitial.version,
            labels: {
              navLabel: "Shipments",
              singular: "Shipment",
              plural: "Shipments",
              statusLabels: { pending: "Queued", delivered: "Completed" },
            },
            settings: { numberPrefix: "SHP-", defaultDeliveryFeeMinor: 12000 },
          },
          "platform"
        )
      );
      expect(ordersUpdated.version).toBe(ordersInitial.version + 1);
      expect(ordersUpdated.effectiveLabels.navLabel).toBe("Shipments");
      expect(ordersUpdated.effectiveLabels.statusLabels.pending).toBe("Queued");
      expect(ordersUpdated.settings).toEqual({
        numberPrefix: "SHP-",
        defaultDeliveryFeeMinor: 12000,
      });

      const inventoryUpdated = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "inventory",
          {
            expectedVersion: 1,
            settings: { defaultLowStockThreshold: 25 },
          },
          "office"
        )
      );
      expect(inventoryUpdated.settings).toEqual({ defaultLowStockThreshold: 25 });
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

      const list = await api.moduleConfig.listPlatformFieldDefinitions(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "customer"
      );
      expect(list.some((f) => f.id === created.id)).toBe(true);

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
    it("clears overrides back to inherited defaults when labels object is empty", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

      await api.moduleConfig.updateOfficeModuleConfig(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        "customers",
        { expectedVersion: 1, labels: { navLabel: "Clients", singular: "Client", plural: "Clients" } },
        "office"
      );

      const reset = OfficeModuleConfigDtoSchema.parse(
        await api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "customers",
          { expectedVersion: 2, labels: {} },
          "office"
        )
      );
      expect(reset.effectiveLabels.navLabel).toBe("Customers");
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
        { expectedVersion: 1, settings: { defaultLowStockThreshold: 15 } },
        "office"
      );

      await expect(
        api.moduleConfig.updateOfficeModuleConfig(
          SEED_IDS.tenant.sst,
          SEED_IDS.office.chittagong,
          "inventory",
          { expectedVersion: 1, settings: { defaultLowStockThreshold: 30 } },
          "office"
        )
      ).rejects.toMatchObject({ status: 409, code: "CONFIG_VERSION_CONFLICT" });
    });

    it("returns 400 on malformed JSON, 404 on unknown module, 422 on invalid settings, and 403 for non-platform user", async () => {
      const store = getStore();
      store.setCurrentUser(SEED_IDS.user.sakib);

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
          { expectedVersion: 1, settings: { numberPrefix: "BAD PREFIX!", defaultDeliveryFeeMinor: -5 } },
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
        api.moduleConfig.getTenantLabels(SEED_IDS.tenant.sst, "platform")
      ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
    });
  });
});
