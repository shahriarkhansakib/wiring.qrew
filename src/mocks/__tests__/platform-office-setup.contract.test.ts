import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isApiError } from "@/api";
import { officeSetupApi } from "@/api/endpoints/office-setup";
import { setupQueryKey } from "@/api/setup-scope";
import { listPlatformOfficeRolePermissions } from "@/api/endpoints/office-roles";
import {
  ApiErrorSchema,
  ExpenseCategoryDtoSchema,
  FileWorkflowDtoSchema,
  InvoiceTemplateDtoSchema,
  InvoiceTemplateVersionDtoSchema,
  PaymentMethodDtoSchema,
  PermissionCatalogItemDtoSchema,
  RoleDtoSchema,
  type OfficeModuleKey,
} from "@/contracts";
import { OWNER_ONLY_PERMISSION_KEYS } from "@/lib/built-in-roles";
import { SEED_IDS } from "@/lib/seed-ids";
import * as access from "../handlers/access";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();
const platform = officeSetupApi.platform;
const office = officeSetupApi.office;

const SETUP_MODULES: OfficeModuleKey[] = [
  "wallets",
  "expenses",
  "finances",
  "clients",
  "invoices",
  "invoice_templates",
  "ops_files",
  "members",
  "roles",
];

let tenantId: string;
let officeId: string;

/** A new office with the setup modules granted and, by default, none of them enabled. */
async function newOffice(granted: OfficeModuleKey[] = SETUP_MODULES, enabled: OfficeModuleKey[] = []) {
  const store = getStore();
  store.setCurrentUser(SEED_IDS.user.sakib);
  const tenant = store.createTenant({
    name: "Setup Co",
    plan: "enterprise",
    ownerName: "Owner",
    ownerEmail: "owner@setup.test",
  });
  const created = store.createOffice(tenant.id, { name: "Main", location: "Dhaka" });
  await api.platform.modules.updateTenantModules(tenant.id, { granted: SETUP_MODULES });
  await api.platform.modules.updateOfficeModules(tenant.id, created.id, { granted, enabled });
  tenantId = tenant.id;
  officeId = created.id;
}

async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  if (!isApiError(error)) throw new Error("expected an ApiError");
  return { status: error.status, code: error.code };
}

const platformPath = (path: string) =>
  `/platform/tenants/${tenantId}/offices/${officeId}${path}`;

describe("platform office setup mocks", () => {
  describe("happy paths", () => {
    beforeEach(() => newOffice());

    it("builds and publishes a template that the office then reads", async () => {
      const created = InvoiceTemplateDtoSchema.parse(
        await platform.invoiceTemplates.create(tenantId, officeId, {
          name: "Standard",
          code: "STD",
          kind: "general",
        })
      );
      const version = InvoiceTemplateVersionDtoSchema.parse(
        await platform.invoiceTemplates.publish(tenantId, officeId, created.id, {
          lockVersion: created.lockVersion,
        })
      );
      expect(version.versionNo).toBe(1);

      await api.platform.modules.updateOfficeModules(tenantId, officeId, {
        granted: SETUP_MODULES,
        enabled: ["clients", "invoices", "invoice_templates"],
      });
      const seen = await office.invoiceTemplates.list(tenantId, officeId);
      expect(seen.items.map((t) => t.code)).toContain("STD");
    });

    it("adds a stage, a category, a payment method and a role that the office has", async () => {
      await platform.fileWorkflow.createStage(tenantId, officeId, { key: "platform-review", name: "Platform review", color: null });
      ExpenseCategoryDtoSchema.parse(
        await platform.expenseCategories.create(tenantId, officeId, { name: "Platform only", token: "PLATFORM_ONLY" })
      );
      PaymentMethodDtoSchema.parse(
        await platform.paymentMethods.createPaymentMethod(tenantId, officeId, { name: "Voucher" })
      );
      RoleDtoSchema.parse(
        await platform.roles.create(tenantId, officeId, {
          key: "clerk",
          name: "Clerk",
          permissions: ["office.role.read"],
        })
      );

      await api.platform.modules.updateOfficeModules(tenantId, officeId, {
        granted: SETUP_MODULES,
        enabled: ["ops_files", "wallets", "expenses", "clients", "finances", "members", "roles"],
      });
      const workflow = FileWorkflowDtoSchema.parse(
        await office.fileWorkflow.getWorkflow(tenantId, officeId)
      );
      expect(workflow.stages.map((s) => s.key)).toContain("platform-review");
      const categories = await office.expenseCategories.list(tenantId, officeId);
      expect(categories.items.map((c) => c.token)).toContain("PLATFORM_ONLY");
      const methods = await office.paymentMethods.listPaymentMethods(tenantId, officeId);
      expect(methods.items.map((m) => m.name)).toContain("Voucher");
      const roles = await office.roles.list(tenantId, officeId);
      expect(roles.map((r) => r.name)).toContain("Clerk");
    });

    it("lists the permissions an office role may hold, without owner-only keys", async () => {
      const items = PermissionCatalogItemDtoSchema.array().parse(
        await listPlatformOfficeRolePermissions(tenantId, officeId)
      );
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.scopeType === "office" || i.scopeType === "shared")).toBe(true);
      expect(items.some((i) => OWNER_ONLY_PERMISSION_KEYS.has(i.key))).toBe(false);
    });
  });

  describe("edge cases", () => {
    beforeEach(() => newOffice(SETUP_MODULES, ["clients", "invoices", "invoice_templates"]));

    it("gives the normal version conflict when the office saved the same draft first", async () => {
      const created = await platform.invoiceTemplates.create(tenantId, officeId, {
        name: "Shared",
        code: "SHR",
        kind: "general",
      });
      const [first, ...rest] = created.document.columns;
      const body = {
        lockVersion: created.lockVersion,
        document: { ...created.document, columns: [{ ...first, label: "No." }, ...rest] },
      };
      await office.invoiceTemplates.saveDraft(tenantId, officeId, created.id, body);
      expect(
        await failure(platform.invoiceTemplates.saveDraft(tenantId, officeId, created.id, body))
      ).toEqual({ status: 409, code: "STALE_LOCK_VERSION" });
    });
  });

  describe("error cases", () => {
    it("refuses a module that is not granted", async () => {
      await newOffice(["members", "roles"]);
      expect(await failure(platform.invoiceTemplates.list(tenantId, officeId))).toEqual({
        status: 403,
        code: "MODULE_NOT_GRANTED",
      });
      expect(
        await failure(platform.paymentMethods.createPaymentMethod(tenantId, officeId, { name: "X" }))
      ).toEqual({ status: 403, code: "MODULE_NOT_GRANTED" });
    });

    it("answers 404 when the office belongs to another tenant", async () => {
      await newOffice();
      const other = getStore().createTenant({
        name: "Other Co",
        plan: "enterprise",
        ownerName: "Other",
        ownerEmail: "other@setup.test",
      });
      expect(await failure(platform.roles.list(other.id, officeId))).toEqual({
        status: 404,
        code: "OFFICE_NOT_FOUND",
      });
    });

    it("refuses a customer account on a read and a write", async () => {
      await newOffice();
      getStore().setCurrentUser(SEED_IDS.user.nusrat);
      expect((await failure(platform.roles.list(tenantId, officeId))).status).toBe(403);
      expect(
        (await failure(platform.expenseCategories.create(tenantId, officeId, { name: "A", token: "A" })))
          .status
      ).toBe(403);
    });

    it("lets a read-only platform admin read but not write", async () => {
      await newOffice();
      // The mock has no read-only platform role, so the snapshot is narrowed to the read key.
      const full = access.buildAccessSnapshot(getStore());
      const readOnly: typeof full = {
        ...full,
        grants: full.grants.map((grant) =>
          grant.scope.type === "platform"
            ? { ...grant, permissions: ["platform.office.module.read"] }
            : grant
        ),
      };
      const spy = vi.spyOn(access, "buildAccessSnapshot").mockReturnValue(readOnly);
      try {
        await expect(platform.roles.list(tenantId, officeId)).resolves.not.toHaveLength(0);
        for (const write of [
          () => platform.expenseCategories.create(tenantId, officeId, { name: "A", token: "A" }),
          () => platform.paymentMethods.createPaymentMethod(tenantId, officeId, { name: "A" }),
          () => platform.invoiceTemplates.create(tenantId, officeId, { kind: "general", name: "A", code: "A" }),
        ]) {
          expect(await failure(write())).toEqual({ status: 403, code: "FORBIDDEN" });
        }
      } finally {
        spy.mockRestore();
      }
    });

    it("caches platform setup apart from the office's own", () => {
      expect(setupQueryKey("office", ["roles", "O"])).toEqual(["roles", "O"]);
      expect(setupQueryKey("platform", ["roles", "O"])).toEqual(["platform-setup", "roles", "O"]);
    });

    it("mirrors the setup routes only", async () => {
      await newOffice();
      for (const path of ["/expenses", "/members", "/finances/payments", "/invoices"]) {
        const { status, body } = await rawRequest(platformPath(path));
        expect(status).toBe(404);
        ApiErrorSchema.parse(body);
      }
    });
  });
});
