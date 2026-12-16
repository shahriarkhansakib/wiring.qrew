import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { api, ApiError } from "@/api";
import {
  ApiErrorSchema,
  MAX_MINOR_AMOUNT,
  SUBSCRIPTION_PLAN_ERROR_CODES as CODES,
  SubscriptionPlanDtoSchema,
  SubscriptionPlanListResponseSchema,
  SubscriptionPlanTenantListResponseSchema,
  UuidV7Schema,
  type CreateSubscriptionPlanRequest,
} from "@/contracts";
import { setMockControls } from "../inject";
import { toSubscriptionPlanDto } from "../mappers";
import { server } from "../node";
import { rawRequest, TEST_API_BASE_URL, setupMockApi } from "./helpers";
import { SEED_IDS } from "@/lib/seed-ids";

const getStore = setupMockApi();

const PLANS = "/platform/subscription-plans";
const STARTER_UUID = SEED_IDS.plan.starter;
const PROFESSIONAL_UUID = SEED_IDS.plan.professional;
const ENTERPRISE_UUID = SEED_IDS.plan.enterprise;
const UNKNOWN_UUID = "0190a7f2-3c4d-7e5f-8a6b-1c2d3e4f5a6b";

const VALID_CREATE: CreateSubscriptionPlanRequest = {
  name: "Maritime VIP",
  currency: "BDT",
  monthlyPriceMinor: 2_500_000,
  annualPriceMinor: 2_000_000,
};

async function createPlan(overrides: Partial<CreateSubscriptionPlanRequest> = {}) {
  return api.platform.subscriptionPlans.create({ ...VALID_CREATE, ...overrides });
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the request to fail");
}

/** Parses a raw error response with qrew1's envelope and returns it. */
function envelope(body: unknown) {
  return ApiErrorSchema.parse(body).error;
}

describe("GET /api/v1/platform/subscription-plans", () => {
  describe("happy paths", () => {
    it("returns { items, meta } that parses with the contract", async () => {
      const { status, body } = await rawRequest(PLANS);
      expect(status).toBe(200);
      const parsed = SubscriptionPlanListResponseSchema.parse(body);
      expect(parsed.items.map((p) => p.key)).toEqual([
        "Starter",
        "Standard",
        "Professional",
        "Enterprise",
      ]);
      expect(parsed.meta).toEqual({ page: 1, pageSize: 25, totalItems: 4, totalPages: 1 });
    });

    it("maps prices to integer minor units with the plan's currency, and counts tenants", async () => {
      const { items } = await api.platform.subscriptionPlans.list();
      const professional = items.find((p) => p.id === PROFESSIONAL_UUID);
      expect(professional).toMatchObject({
        currency: "USD",
        monthlyPriceMinor: 34_900,
        annualPriceMinor: 27_900,
        isPopular: true,
        isCustom: false,
        accentColor: null,
      });
      const store = getStore();
      const onProfessional = store
        .getTenants()
        .filter((t) => (t.plan ?? "").toLowerCase() === "professional").length;
      expect(professional?.tenantCount).toBe(onProfessional);
      const total = items.reduce((sum, p) => sum + p.tenantCount, 0);
      expect(total).toBe(store.getTenants().length);
    });

    it("gives every plan a stable UUIDv7 id", async () => {
      const { items } = await api.platform.subscriptionPlans.list();
      for (const plan of items) expect(UuidV7Schema.safeParse(plan.id).success).toBe(true);
      expect(items[0]?.id).toBe(STARTER_UUID);
    });
  });

  describe("edge cases", () => {
    it("returns an empty page with correct meta with ?mock_empty=1", async () => {
      setMockControls({ empty: true });
      const { body } = await rawRequest(PLANS);
      expect(SubscriptionPlanListResponseSchema.parse(body)).toEqual({
        items: [],
        meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 },
      });
    });

    it("returns items: [] with the real totals for a page past the end", async () => {
      const page = await api.platform.subscriptionPlans.list({ page: 9, pageSize: 2 });
      expect(page).toEqual({
        items: [],
        meta: { page: 9, pageSize: 2, totalItems: 4, totalPages: 2 },
      });
    });

    it("accepts pageSize 1 and 100", async () => {
      const one = await api.platform.subscriptionPlans.list({ page: 2, pageSize: 1 });
      expect(one.items.map((p) => p.key)).toEqual(["Standard"]);
      expect(one.meta.totalPages).toBe(4);
      const hundred = await api.platform.subscriptionPlans.list({ pageSize: 100 });
      expect(hundred.items).toHaveLength(4);
    });

    it("waits for an injected delay before answering", async () => {
      setMockControls({ delayMs: 60 });
      const started = Date.now();
      await api.platform.subscriptionPlans.list();
      expect(Date.now() - started).toBeGreaterThanOrEqual(50);
    });
  });

  describe("error cases", () => {
    it.each(["pageSize=101", "pageSize=0", "page=0", "page=abc"])(
      "answers 422 VALIDATION_ERROR for %s",
      async (search) => {
        const { status, body } = await rawRequest(`${PLANS}?${search}`);
        expect(status).toBe(422);
        const error = envelope(body);
        expect(error.code).toBe("VALIDATION_ERROR");
        expect(error.details?.[0]?.field).toMatch(/^page/);
      }
    );

    it("surfaces injected 403 and 500 as ApiError with that status", async () => {
      setMockControls({ errorStatus: 403 });
      const forbidden = await rejection(api.platform.subscriptionPlans.list());
      expect([forbidden.status, forbidden.code, forbidden.isForbidden]).toEqual([403, "FORBIDDEN", true]);

      setMockControls({ errorStatus: 500 });
      const failure = await rejection(api.platform.subscriptionPlans.list());
      expect([failure.status, failure.code]).toEqual([500, "INTERNAL_ERROR"]);
      expect(failure.requestId).toMatch(/^req_/);
    });

    it("turns a response that breaks the contract into ApiError INVALID_RESPONSE", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}${PLANS}`, () =>
          HttpResponse.json({ items: [{ id: "plan_starter", monthlyPriceMinor: 49.5 }], meta: {} })
        )
      );
      const error = await rejection(api.platform.subscriptionPlans.list());
      expect(error.code).toBe("INVALID_RESPONSE");
      expect(error.details.length).toBeGreaterThan(0);
    });
  });
});

describe("GET /api/v1/platform/subscription-plans/{planId}", () => {
  describe("happy paths", () => {
    it("returns one plan that parses with the contract", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${ENTERPRISE_UUID}`);
      expect(status).toBe(200);
      expect(SubscriptionPlanDtoSchema.parse(body).key).toBe("Enterprise");
    });
  });

  describe("edge cases", () => {
    it("reads old-store data the contract would reject as valid values", async () => {
      // An unknown currency, an out-of-range quota and an empty feature name in localStorage.
      getStore().updateSubscriptionPlan(SEED_IDS.plan.starter, {
        quotas: { clients: 5_000_000, staff: 0 },
        entitlements: [
          { name: "  ", included: true },
          { name: "Kept", included: true },
        ],
      });
      const { status, body } = await rawRequest(`${PLANS}/${STARTER_UUID}`);
      expect(status).toBe(200);
      const plan = SubscriptionPlanDtoSchema.parse(body);
      expect(plan.quotas).toMatchObject({ clients: 1_000_000, staff: 1 });
      expect(plan.entitlements).toEqual([{ name: "Kept", included: true }]);
    });

    it("reads a withdrawn or unknown stored currency as USD", () => {
      const stored = getStore().getSubscriptionPlan(SEED_IDS.plan.starter);
      expect(stored).not.toBeNull();
      for (const currency of ["HRK", "XYZ", undefined]) {
        const dto = toSubscriptionPlanDto({ ...stored!, currency }, []);
        expect(SubscriptionPlanDtoSchema.parse(dto).currency).toBe("USD");
      }
    });
  });

  describe("error cases", () => {
    it("answers 404 PLAN_NOT_FOUND for a UUID no plan has", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${UNKNOWN_UUID}`);
      expect(status).toBe(404);
      expect(envelope(body).code).toBe(CODES.notFound);
    });

    it("answers 422 naming planId for a legacy id", async () => {
      const { status, body } = await rawRequest(`${PLANS}/plan_starter`);
      expect(status).toBe(422);
      expect(envelope(body).details?.[0]?.field).toBe("planId");
    });
  });
});

describe("POST /api/v1/platform/subscription-plans", () => {
  describe("happy paths", () => {
    it("answers 201 with a custom plan that then appears in the list", async () => {
      const { status, body } = await rawRequest(PLANS, { method: "POST", body: VALID_CREATE });
      expect(status).toBe(201);
      const created = SubscriptionPlanDtoSchema.parse(body);
      expect(created).toMatchObject({
        name: "Maritime VIP",
        key: "Maritime VIP",
        isCustom: true,
        currency: "BDT",
        monthlyPriceMinor: 2_500_000,
        annualPriceMinor: 2_000_000,
        tenantCount: 0,
      });
      const { items } = await api.platform.subscriptionPlans.list();
      expect(items.at(-1)?.id).toBe(created.id);
      // The old store keeps major units for the unmigrated screens.
      expect(getStore().getSubscriptionPlan("Maritime VIP")?.monthlyPrice).toBe(25_000);
    });

    it("keeps one Best Choice: a popular new plan demotes the others", async () => {
      await createPlan({ isPopular: true, badge: "Best Choice" });
      const { items } = await api.platform.subscriptionPlans.list();
      expect(items.filter((p) => p.isPopular).map((p) => p.name)).toEqual(["Maritime VIP"]);
      expect(items.find((p) => p.id === PROFESSIONAL_UUID)?.badge).toBe("");
    });
  });

  describe("edge cases", () => {
    it("round-trips the largest allowed amount exactly", async () => {
      const plan = await createPlan({ monthlyPriceMinor: MAX_MINOR_AMOUNT, annualPriceMinor: MAX_MINOR_AMOUNT - 1 });
      expect([plan.monthlyPriceMinor, plan.annualPriceMinor]).toEqual([MAX_MINOR_AMOUNT, MAX_MINOR_AMOUNT - 1]);
    });

    it("allows a price of zero", async () => {
      const plan = await createPlan({ monthlyPriceMinor: 0, annualPriceMinor: 0 });
      expect([plan.monthlyPriceMinor, plan.annualPriceMinor]).toEqual([0, 0]);
    });

    it("round-trips a zero-decimal and a three-decimal currency exactly", async () => {
      const yen = await createPlan({ name: "Yen", currency: "JPY", monthlyPriceMinor: 1999, annualPriceMinor: 1500 });
      expect([yen.monthlyPriceMinor, yen.annualPriceMinor]).toEqual([1999, 1500]);
      const dinar = await createPlan({ name: "Dinar", currency: "KWD", monthlyPriceMinor: 12_345, annualPriceMinor: 1 });
      expect([dinar.monthlyPriceMinor, dinar.annualPriceMinor]).toEqual([12_345, 1]);
    });

    it("round-trips an 80-character name and a Bangla name", async () => {
      const long = "N".repeat(80);
      expect((await createPlan({ name: long })).name).toBe(long);
      const bangla = await createPlan({ name: "প্রিমিয়াম প্ল্যান" });
      expect(bangla.name).toBe("প্রিমিয়াম প্ল্যান");
      const fetched = await api.platform.subscriptionPlans.get(bangla.id);
      expect(fetched.key).toBe("প্রিমিয়াম প্ল্যান");
    });

    it("trims text and upper-cases the accent colour", async () => {
      const plan = await createPlan({ name: "  Spaced  ", accentColor: "#7c3aed" });
      expect([plan.name, plan.accentColor]).toEqual(["Spaced", "#7C3AED"]);
    });
  });

  describe("error cases", () => {
    it("answers 422 with one details entry per invalid field", async () => {
      const { status, body } = await rawRequest(PLANS, {
        method: "POST",
        body: { name: "", currency: "BDT", monthlyPriceMinor: -1, annualPriceMinor: 10, quotas: { staff: 0 } },
      });
      expect(status).toBe(422);
      const error = envelope(body);
      expect(error.code).toBe("VALIDATION_ERROR");
      expect(error.details?.map((d) => d.field).sort()).toEqual([
        "monthlyPriceMinor",
        "name",
        "quotas.staff",
      ]);
    });

    it.each([
      ["a fraction of a minor unit", { monthlyPriceMinor: 2499.5 }, "monthlyPriceMinor"],
      ["an amount above the maximum", { annualPriceMinor: MAX_MINOR_AMOUNT + 1 }, "annualPriceMinor"],
      ["a quota above 1,000,000", { quotas: { clients: 1_000_001 } }, "quotas.clients"],
      ["a missing currency", { currency: undefined }, "currency"],
      ["an unknown currency code", { currency: "XYZ" }, "currency"],
      ["a lower-case currency code", { currency: "bdt" }, "currency"],
      ["a name over 80 characters", { name: "N".repeat(81) }, "name"],
      ["a malformed accent colour", { accentColor: "blue" }, "accentColor"],
      ["an unknown field", { monthlyPrice: 49 }, ""],
    ])("answers 422 for %s", async (_label, overrides, field) => {
      const { status, body } = await rawRequest(PLANS, {
        method: "POST",
        body: { ...VALID_CREATE, ...overrides },
      });
      expect(status).toBe(422);
      const details = envelope(body).details ?? [];
      expect(details.some((d) => (d.field ?? "") === field)).toBe(true);
    });

    it("answers 422 for a duplicate entitlement name", async () => {
      const { status, body } = await rawRequest(PLANS, {
        method: "POST",
        body: {
          ...VALID_CREATE,
          entitlements: [
            { name: "VPN", included: true },
            { name: "vpn", included: false },
          ],
        },
      });
      expect(status).toBe(422);
      expect(envelope(body).details?.[0]?.field).toBe("entitlements.1.name");
    });

    it("answers 400 for a body that is not JSON", async () => {
      const { status, body } = await rawRequest(PLANS, { method: "POST", rawBody: "{not json" });
      expect(status).toBe(400);
      expect(envelope(body).code).toBe("VALIDATION_ERROR");
    });

    it("answers 409 PLAN_NAME_TAKEN for a duplicate name, ignoring case", async () => {
      const error = await rejection(createPlan({ name: "professional" }));
      expect([error.status, error.code]).toEqual([409, CODES.nameTaken]);
      expect(error.details.map((d) => d.field)).toEqual(["name", "key"]);
    });
  });
});

describe("PATCH /api/v1/platform/subscription-plans/{planId}", () => {
  describe("happy paths", () => {
    it("answers 200 and the list reflects the change", async () => {
      const updated = await api.platform.subscriptionPlans.update(STARTER_UUID, {
        monthlyPriceMinor: 5_900,
        quotas: { offices: 3 },
      });
      expect(updated.monthlyPriceMinor).toBe(5_900);
      expect(updated.quotas).toMatchObject({ offices: 3, staff: 10 });
      const { items } = await api.platform.subscriptionPlans.list();
      expect(items[0]?.monthlyPriceMinor).toBe(5_900);
    });

    it("changes the currency together with both prices", async () => {
      const updated = await api.platform.subscriptionPlans.update(STARTER_UUID, {
        currency: "BDT",
        monthlyPriceMinor: 500_000,
        annualPriceMinor: 400_000,
      });
      expect(updated).toMatchObject({ currency: "BDT", monthlyPriceMinor: 500_000, annualPriceMinor: 400_000 });
    });
  });

  describe("edge cases", () => {
    it("renaming a custom plan's key moves its tenants to the new key", async () => {
      const plan = await createPlan();
      getStore().updateTenant(SEED_IDS.tenant.sst, { plan: "Maritime VIP" });
      const renamed = await api.platform.subscriptionPlans.update(plan.id, {
        name: "Maritime Elite",
        key: "Maritime Elite",
      });
      expect(renamed.tenantCount).toBe(1);
      expect(getStore().getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Maritime Elite");
      const { items: tenants } = await api.platform.tenants.list();
      expect(tenants.find((t) => t.id === SEED_IDS.tenant.sst)?.planKey).toBe("Maritime Elite");
    });

    it("promoting a plan demotes the current Best Choice", async () => {
      await api.platform.subscriptionPlans.update(ENTERPRISE_UUID, { isPopular: true });
      const { items } = await api.platform.subscriptionPlans.list();
      expect(items.filter((p) => p.isPopular).map((p) => p.key)).toEqual(["Enterprise"]);
    });

    it("merges a partial quota update and keeps the other quotas", async () => {
      const before = await api.platform.subscriptionPlans.get(ENTERPRISE_UUID);
      const updated = await api.platform.subscriptionPlans.update(ENTERPRISE_UUID, { quotas: { staff: 12 } });
      expect(updated.quotas).toEqual({ ...before.quotas, staff: 12 });
    });

    it("clears the accent colour with null", async () => {
      await api.platform.subscriptionPlans.update(STARTER_UUID, { accentColor: "#123456" });
      const cleared = await api.platform.subscriptionPlans.update(STARTER_UUID, { accentColor: null });
      expect(cleared.accentColor).toBeNull();
    });
  });

  describe("error cases", () => {
    it("answers 400 PLAN_BUILT_IN_IMMUTABLE when a built-in plan's name changes", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${STARTER_UUID}`, {
        method: "PATCH",
        body: { name: "Beginner" },
      });
      expect(status).toBe(400);
      const error = envelope(body);
      expect(error.code).toBe(CODES.builtInImmutable);
      expect(error.details?.[0]?.field).toBe("name");
      expect(getStore().getSubscriptionPlan(SEED_IDS.plan.starter)?.name).toBe("Starter");
    });

    it("answers 400 PLAN_BUILT_IN_IMMUTABLE naming key when only the key changes", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${STARTER_UUID}`, {
        method: "PATCH",
        body: { key: "beginner" },
      });
      expect(status).toBe(400);
      const error = envelope(body);
      expect(error.code).toBe(CODES.builtInImmutable);
      expect(error.details?.map((d) => d.field)).toEqual(["key"]);
    });

    it("answers 422 for an empty body", async () => {
      const { status } = await rawRequest(`${PLANS}/${STARTER_UUID}`, { method: "PATCH", body: {} });
      expect(status).toBe(422);
    });

    it("answers 422 naming each price when the currency changes without them", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${STARTER_UUID}`, {
        method: "PATCH",
        body: { currency: "EUR", monthlyPriceMinor: 4_500 },
      });
      expect(status).toBe(422);
      expect(envelope(body).details?.map((d) => d.field)).toEqual(["annualPriceMinor"]);
    });

    it("answers 409 when a rename takes another plan's name", async () => {
      const plan = await createPlan();
      const error = await rejection(
        api.platform.subscriptionPlans.update(plan.id, { name: "Enterprise" })
      );
      expect([error.status, error.code]).toEqual([409, CODES.nameTaken]);
    });

    it("answers 404 for an unknown plan", async () => {
      const error = await rejection(
        api.platform.subscriptionPlans.update(UNKNOWN_UUID, { tagline: "x" })
      );
      expect([error.status, error.code]).toEqual([404, CODES.notFound]);
    });
  });
});

describe("DELETE /api/v1/platform/subscription-plans/{planId}", () => {
  describe("happy paths", () => {
    it("answers 204 with no body for an unused custom plan, which is then gone", async () => {
      const plan = await createPlan();
      const { status, body } = await rawRequest(`${PLANS}/${plan.id}`, { method: "DELETE" });
      expect([status, body]).toEqual([204, undefined]);
      const { items } = await api.platform.subscriptionPlans.list();
      expect(items.some((p) => p.id === plan.id)).toBe(false);
    });

    it("answers 204 for an unused plan even with reassignTo", async () => {
      const plan = await createPlan();
      const { status } = await rawRequest(`${PLANS}/${plan.id}?reassignTo=${STARTER_UUID}`, {
        method: "DELETE",
      });
      expect(status).toBe(204);
    });

    it("moves the plan's tenants to reassignTo", async () => {
      const plan = await createPlan();
      getStore().updateTenant(SEED_IDS.tenant.sst, { plan: "Maritime VIP" });
      await api.platform.subscriptionPlans.remove(plan.id, { reassignTo: STARTER_UUID });
      expect(getStore().getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Starter");
    });
  });

  describe("edge cases", () => {
    it("answers 404 PLAN_NOT_FOUND to a second delete", async () => {
      const plan = await createPlan();
      await api.platform.subscriptionPlans.remove(plan.id);
      const error = await rejection(api.platform.subscriptionPlans.remove(plan.id));
      expect([error.status, error.code]).toEqual([404, CODES.notFound]);
    });
  });

  describe("error cases", () => {
    it("answers 409 PLAN_IN_USE naming reassignTo when tenants use the plan", async () => {
      const plan = await createPlan();
      getStore().updateTenant(SEED_IDS.tenant.sst, { plan: "Maritime VIP" });
      const { status, body } = await rawRequest(`${PLANS}/${plan.id}`, { method: "DELETE" });
      expect(status).toBe(409);
      const error = envelope(body);
      expect(error.code).toBe(CODES.inUse);
      expect(error.details?.[0]).toMatchObject({ field: "reassignTo", message: "1 tenant uses this plan" });
      expect(getStore().getTenantById(SEED_IDS.tenant.sst)?.plan).toBe("Maritime VIP");
    });

    it("answers 409 PLAN_BUILT_IN for a built-in plan", async () => {
      const error = await rejection(api.platform.subscriptionPlans.remove(STARTER_UUID));
      expect([error.status, error.code]).toEqual([409, CODES.builtIn]);
    });

    it("answers 422 naming reassignTo when it is the same plan, unknown, or malformed", async () => {
      const plan = await createPlan();
      for (const reassignTo of [plan.id, UNKNOWN_UUID, "plan_starter"]) {
        const { status, body } = await rawRequest(`${PLANS}/${plan.id}?reassignTo=${reassignTo}`, {
          method: "DELETE",
        });
        expect(status).toBe(422);
        expect(envelope(body).details?.[0]?.field).toBe("reassignTo");
      }
    });
  });
});

describe("POST /api/v1/platform/subscription-plans/reset", () => {
  describe("happy paths", () => {
    it("restores the built-in set, deletes custom plans and moves their tenants to Enterprise", async () => {
      await api.platform.subscriptionPlans.update(STARTER_UUID, { monthlyPriceMinor: 1 });
      await createPlan();
      getStore().updateTenant(SEED_IDS.tenant.apex, { plan: "Maritime VIP" });

      const { status, body } = await rawRequest(`${PLANS}/reset`, { method: "POST" });
      expect(status).toBe(200);
      const page = SubscriptionPlanListResponseSchema.parse(body);
      expect(page.items.map((p) => p.key)).toEqual(["Starter", "Standard", "Professional", "Enterprise"]);
      expect(page.items[0]?.monthlyPriceMinor).toBe(4_900);
      expect(getStore().getTenantById(SEED_IDS.tenant.apex)?.plan).toBe("Enterprise");
    });
  });

  describe("edge cases", () => {
    it("keeps tenants on built-in plans where they are", async () => {
      await createPlan();
      await api.platform.subscriptionPlans.reset();
      expect(getStore().getTenantById(SEED_IDS.tenant.apex)?.plan).toBe("Professional");
    });
  });

  describe("error cases", () => {
    it("surfaces an injected 403 as ApiError FORBIDDEN", async () => {
      setMockControls({ errorStatus: 403 });
      const error = await rejection(api.platform.subscriptionPlans.reset());
      expect(error.status).toBe(403);
    });
  });
});

describe("GET /api/v1/platform/subscription-plans/{planId}/tenants (proposed)", () => {
  describe("happy paths", () => {
    it("returns the plan's tenants as a page that parses with the contract", async () => {
      const { status, body } = await rawRequest(`${PLANS}/${ENTERPRISE_UUID}/tenants`);
      expect(status).toBe(200);
      const page = SubscriptionPlanTenantListResponseSchema.parse(body);
      const expected = getStore()
        .getTenants()
        .filter((t) => (t.plan ?? "").toLowerCase() === "enterprise")
        .map((t) => t.id);
      expect(page.items.map((t) => t.id)).toEqual(expected);
      expect(page.items.every((t) => t.planKey === "Enterprise")).toBe(true);
      expect(page.meta.totalItems).toBe(expected.length);
    });
  });

  describe("edge cases", () => {
    it("returns an empty page for a plan nobody uses", async () => {
      const page = await api.platform.subscriptionPlans.listTenants(STARTER_UUID);
      expect(page).toEqual({ items: [], meta: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0 } });
    });

    it("pages through the tenants", async () => {
      const page = await api.platform.subscriptionPlans.listTenants(ENTERPRISE_UUID, { page: 2, pageSize: 1 });
      expect(page.items).toHaveLength(1);
      expect(page.meta).toMatchObject({ page: 2, pageSize: 1 });
    });
  });

  describe("error cases", () => {
    it("answers 404 for an unknown plan", async () => {
      expect((await rawRequest(`${PLANS}/${UNKNOWN_UUID}/tenants`)).status).toBe(404);
    });

    it("answers 422 for pageSize 101", async () => {
      expect((await rawRequest(`${PLANS}/${ENTERPRISE_UUID}/tenants?pageSize=101`)).status).toBe(422);
    });
  });
});
