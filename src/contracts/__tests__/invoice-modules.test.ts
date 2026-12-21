import { describe, expect, it } from "vitest";
import {
  EffectiveOfficeLabelsDtoSchema,
  MODULE_LABEL_DEFAULTS,
  OfficeModulesDtoSchema,
  TenantInterfaceLabelsDtoSchema,
} from "@/contracts";

const tenantId = "01890000-0000-7000-8000-000000000001";
const officeId = "01890000-0000-7000-8000-000000000002";
/** Qrew sends an entry for every active module. */
const labels = { ...MODULE_LABEL_DEFAULTS, invoices: { nav: "Bills", singular: "Bill", plural: "Bills" } };
const terms = {
  tenant: { singular: "Tenant", plural: "Tenants" },
  office: { singular: "Office", plural: "Offices" },
  member: { singular: "Member", plural: "Members" },
};
const modules = (moduleKey: string) => ({
  allowModuleToggle: true,
  officeAdminRoleManagement: true,
  modules: [{ moduleKey, granted: true, enabled: false, enabledAt: null, enabledBy: null }],
});

describe("responses that name the invoices module", () => {
  describe("happy paths", () => {
    it("parses effective labels, tenant labels and the office module list", () => {
      expect(EffectiveOfficeLabelsDtoSchema.parse({ tenantId, officeId, labels, terms }).labels).toEqual(labels);
      expect(TenantInterfaceLabelsDtoSchema.parse({ tenantId, labels, terms }).labels).toEqual(labels);
      expect(OfficeModulesDtoSchema.parse(modules("invoices")).modules[0].moduleKey).toBe("invoices");
    });
  });

  describe("error cases", () => {
    it("still rejects an unknown module key", () => {
      expect(OfficeModulesDtoSchema.safeParse(modules("invoicing")).success).toBe(false);
    });
  });
});
