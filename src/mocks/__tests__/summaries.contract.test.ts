import { describe, expect, it } from "vitest";
import { api, isApiError } from "@/api";
import {
  DEFAULT_SUMMARY_TIMEZONE,
  OfficeSummaryDtoSchema,
  PlatformSummaryDtoSchema,
  TenantSummaryDtoSchema,
} from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { setMockControls } from "../inject";
import { rawRequest, setupMockApi } from "./helpers";

const getStore = setupMockApi();

const UNKNOWN_UUID_V7 = "0195a1b2-3c4d-7e8f-9a0b-999999999999";

describe("Summary endpoints MSW contracts (Qrew #72)", () => {
  describe("happy paths", () => {
    it("returns PlatformSummaryDto for a platform admin", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.sakib);

      const summary = PlatformSummaryDtoSchema.parse(await api.platform.tenants.summary());
      expect(summary.tenants.total).toBe(
        summary.tenants.active + summary.tenants.suspended
      );
      expect(summary.recentTenants.length).toBeLessThanOrEqual(5);
      expect(summary.officeCount).toBeGreaterThanOrEqual(0);
    });

    it("returns TenantSummaryDto with all permitted fields for a tenant owner", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const summary = TenantSummaryDtoSchema.parse(
        await api.tenant.workspace.getSummary(SEED_IDS.tenant.sst)
      );
      expect(summary.timeZone).toBe(DEFAULT_SUMMARY_TIMEZONE);
      expect(summary.officeCount).toBeGreaterThan(0);
      expect(summary.memberCount).toBeGreaterThanOrEqual(0);
      expect(summary.pendingInvitations).toBeGreaterThanOrEqual(0);
      // The tenant interface shows no office business numbers.
      expect(summary).not.toHaveProperty("todayOrders");
    });

    it("returns OfficeSummaryDto with order and stock breakdowns for an office admin/owner", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const summary = OfficeSummaryDtoSchema.parse(
        await api.commerce.getOfficeSummary(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(summary.timeZone).toBe(DEFAULT_SUMMARY_TIMEZONE);
      expect(summary.todayOrdersByStatus).toBeDefined();
      expect(summary.pendingOrders).toBeGreaterThanOrEqual(0);
      expect(summary.todayOrdersBySource).toBeDefined();
      expect(summary.lowStockVariantCount).toBeGreaterThanOrEqual(0);
    });
  });

  describe("edge cases", () => {
    it("omits unpermitted fields (never returns 0) when caller lacks permissions", async () => {
      const db = getStore();
      const stockOnlyUser = db.createPlatformUser({
        name: "Stock Viewer",
        email: "stock-viewer@sst.com",
        platformRole: "Platform User",
      });
      db.setCurrentUser(SEED_IDS.user.rafiq);
      db.data.tenantMembers.push({
        id: "01960a90-0000-7000-8000-000000000001",
        tenantId: SEED_IDS.tenant.sst,
        userId: stockOnlyUser.id,
        tenantRole: "Minimal",
        status: "Active",
        joinedAt: "2026-01-01",
      });
      const stockRole = await api.office.roles.create(
        SEED_IDS.tenant.sst,
        SEED_IDS.office.chittagong,
        {
          key: "stock_counter",
          name: "Stock Counter",
          permissions: ["office.commerce.stock.read"],
        }
      );
      await api.office.roles.assignMember(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong, {
        email: stockOnlyUser.email,
        roleId: stockRole.id,
      });

      db.setCurrentUser(stockOnlyUser.id);

      const tenantRes = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/summary`);
      expect(tenantRes.status).toBe(200);
      const parsedTenant = TenantSummaryDtoSchema.parse(tenantRes.body);
      expect(parsedTenant.timeZone).toBe(DEFAULT_SUMMARY_TIMEZONE);
      expect("memberCount" in (tenantRes.body as Record<string, unknown>)).toBe(false);
      expect("pendingInvitations" in (tenantRes.body as Record<string, unknown>)).toBe(false);
      expect("todayOrders" in (tenantRes.body as Record<string, unknown>)).toBe(false);

      const officeRes = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/summary`
      );
      expect(officeRes.status).toBe(200);
      const parsedOffice = OfficeSummaryDtoSchema.parse(officeRes.body);
      expect(parsedOffice.lowStockVariantCount).toBeGreaterThanOrEqual(0);
      expect("todayOrdersByStatus" in (officeRes.body as Record<string, unknown>)).toBe(false);
      expect("pendingOrders" in (officeRes.body as Record<string, unknown>)).toBe(false);
      expect("todayOrdersBySource" in (officeRes.body as Record<string, unknown>)).toBe(false);
    });

    it("returns empty/zero counts for permitted fields when mock_empty=1", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.sakib);
      setMockControls({ empty: true });

      const platform = PlatformSummaryDtoSchema.parse(await api.platform.tenants.summary());
      expect(platform).toEqual({
        tenants: { total: 0, active: 0, suspended: 0 },
        officeCount: 0,
        recentTenants: [],
      });

      const office = OfficeSummaryDtoSchema.parse(
        await api.commerce.getOfficeSummary(SEED_IDS.tenant.sst, SEED_IDS.office.chittagong)
      );
      expect(office.pendingOrders).toBe(0);
      expect(office.lowStockVariantCount).toBe(0);
    });
  });

  describe("error cases", () => {
    it("returns 403 FORBIDDEN on /platform/summary for non-platform users", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      await expect(api.platform.tenants.summary()).rejects.toSatisfy(
        (err) => isApiError(err) && err.status === 403 && err.code === "FORBIDDEN"
      );
    });

    it("returns 422 for invalid UUIDv7 and 404 for unknown tenant/office", async () => {
      const db = getStore();
      db.setCurrentUser(SEED_IDS.user.rafiq);

      const badTenant = await rawRequest("/tenants/not-a-uuid/summary");
      expect(badTenant.status).toBe(422);

      const missingTenant = await rawRequest(`/tenants/${UNKNOWN_UUID_V7}/summary`);
      expect(missingTenant.status).toBe(404);

      const badOffice = await rawRequest(`/tenants/${SEED_IDS.tenant.sst}/offices/bad-id/summary`);
      expect(badOffice.status).toBe(422);

      const missingOffice = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${UNKNOWN_UUID_V7}/summary`
      );
      expect(missingOffice.status).toBe(404);
    });

    it("returns 403 FORBIDDEN on office summary when caller has no access to that office", async () => {
      const db = getStore();
      const unassigned = db.createPlatformUser({
        name: "Unassigned User",
        email: "unassigned-summary@qrew.io",
        platformRole: "Platform User",
      });
      db.setCurrentUser(unassigned.id);

      const res = await rawRequest(
        `/tenants/${SEED_IDS.tenant.sst}/offices/${SEED_IDS.office.chittagong}/summary`
      );
      expect(res.status).toBe(403);
    });
  });
});
