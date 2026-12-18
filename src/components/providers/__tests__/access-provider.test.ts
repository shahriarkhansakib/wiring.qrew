import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  CLIENT_ERROR_CODES,
  api,
  computeAccessSnapshotRefetchInterval,
  queryKeys,
  setOnForbidden,
  setOnUnauthorized,
  shouldRetryAccessSnapshot,
} from "@/api";
import { TenantPortalAccessContextDtoSchema, type AccessSnapshotDto, type TenantPortalAccessContextDto } from "@/contracts";
import { getAccessSnapshotRemainingMs } from "@/lib/access";
import { SEED_IDS } from "@/lib/seed-ids";
import { server } from "@/mocks/node";
import { setupMockApi, TEST_API_BASE_URL } from "@/mocks/__tests__/helpers";
import { resolveAccessSnapshotSource } from "../access-source";
import {
  AccessProvider,
  bindAccessRefreshOnForbidden,
  bindRedirectOnUnauthorized,
  Can,
  useAccess,
  useCan,
} from "../AccessProvider";

let mockPathname = "/platform/tenants";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
  }),
}));

setupMockApi();

afterEach(() => {
  vi.useRealTimers();
  mockPathname = "/platform/tenants";
  setOnForbidden(null);
  setOnUnauthorized(null);
});

function createValidSnapshot(): AccessSnapshotDto {
  const now = Date.now();
  return {
    catalogVersion: "1.0.0",
    subject: {
      userId: SEED_IDS.user.rafiq,
      email: "rafiq@qrew.io",
      name: "Rafiqul Islam",
    },
    grants: [
      {
        scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
        permissions: ["tenant:read"],
      },
    ],
    entitlements: [
      {
        tenantId: SEED_IDS.tenant.sst,
        officeId: SEED_IDS.office.chittagong,
        modules: ["commerce"],
      },
    ],
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 15 * 60 * 1000).toISOString(),
  };
}

function createPortalAccessContext(
  actorKind: TenantPortalAccessContextDto["actorKind"]
): TenantPortalAccessContextDto {
  const isUniversal = actorKind === "universal_user";
  return TenantPortalAccessContextDtoSchema.parse({
    actorKind,
    canReturnToUniversalHub: isUniversal,
    tenant: {
      id: SEED_IDS.tenant.sst,
      name: "SST",
      slug: "sst",
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      roleKey: isUniversal ? "owner" : "office_staff",
      membershipStatus: "active",
    },
    membership: {
      id: SEED_IDS.user.nusrat,
      userId: isUniversal ? SEED_IDS.user.rafiq : null,
      email: isUniversal ? "rafiq@qrew.io" : "nusrat@sst.com",
      name: isUniversal ? "Rafiqul Islam" : "Nusrat Jahan",
      accountType: isUniversal ? "universal" : "tenant_local",
      roleId: "01900000-0000-7000-8000-000000000101",
      roleKey: isUniversal ? "owner" : "office_staff",
      roleName: isUniversal ? "Owner" : "Office Staff",
      customRoles: [],
      permissions: ["office.commerce.order.read"],
    },
    entryScope: "office",
    defaultOfficeId: SEED_IDS.office.chittagong,
    defaultRedirectPath: "/office/sst/chittagong-store/orders",
  });
}

function Probe() {
  const { isLoading } = useAccess();
  const check = useCan("tenant:read", {
    type: "tenant",
    tenantId: SEED_IDS.tenant.sst,
  });
  return React.createElement(
    "span",
    null,
    `loading=${String(isLoading)};allowed=${String(check.allowed)};reason=${check.reason ?? "none"}`
  );
}

describe("AccessProvider", () => {
  describe("happy paths", () => {
    it("renders <Can> children when snapshot grants permission and renders fallback when denied", () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(queryKeys.account.access(), createValidSnapshot());

      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(Probe),
            React.createElement(
              Can,
              {
                permission: "tenant:read",
                scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
                fallback: React.createElement("span", null, "denied-1"),
              },
              React.createElement("span", null, "allowed-1")
            ),
            React.createElement(
              Can,
              {
                permission: "platform:tenants:delete",
                scope: { type: "platform" },
                fallback: React.createElement("span", null, "denied-2"),
              },
              React.createElement("span", null, "allowed-2")
            )
          )
        )
      );

      expect(html).toContain("loading=false;allowed=true;reason=none");
      expect(html).toContain("allowed-1");
      expect(html).not.toContain("denied-1");
      expect(html).toContain("denied-2");
      expect(html).not.toContain("allowed-2");
    });

    it("invalidates the access snapshot query when apiFetch receives a 403", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(queryKeys.account.access(), createValidSnapshot());
      const unbind = bindAccessRefreshOnForbidden(queryClient);

      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json(
            { error: { code: "FORBIDDEN", message: "No access", requestId: "req_403" } },
            { status: 403 }
          )
        )
      );

      await expect(api.platform.tenants.list()).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });

      expect(queryClient.getQueryState(queryKeys.account.access())?.isInvalidated).toBe(true);
      unbind();
    });

    it("resolves tenant-member snapshot source on office routes and invalidates tenantAccess on 403", async () => {
      const source = resolveAccessSnapshotSource({
        apiMode: "http",
        pathname: "/office/sst/chittagong-store/orders",
        tenantAccessContext: {
          isPending: false,
          error: null,
          data: createPortalAccessContext("tenant_member"),
        },
      });
      expect(source).toEqual({ kind: "tenant-member", tenantSlug: "sst" });

      const universalFromContext = resolveAccessSnapshotSource({
        apiMode: "http",
        pathname: "/office/sst/chittagong-store/orders",
        tenantAccessContext: {
          isPending: false,
          error: null,
          data: createPortalAccessContext("universal_user"),
        },
      });
      expect(universalFromContext).toEqual({ kind: "universal" });

      const universalSource = resolveAccessSnapshotSource({
        apiMode: "http",
        pathname: "/office/sst/chittagong-store/orders",
        tenantAccessContext: {
          isPending: false,
          error: new ApiError({ status: 401, code: "UNAUTHORIZED", message: "No member cookie" }),
          data: undefined,
        },
      });
      expect(universalSource).toEqual({ kind: "universal" });

      const queryClient = new QueryClient();
      queryClient.setQueryData(queryKeys.auth.tenantAccess("sst"), createValidSnapshot());
      const unbind = bindAccessRefreshOnForbidden(queryClient, () => source);

      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json(
            { error: { code: "FORBIDDEN", message: "No access", requestId: "req_403_m" } },
            { status: 403 }
          )
        )
      );

      await expect(api.platform.tenants.list()).rejects.toMatchObject({
        status: 403,
      });

      expect(queryClient.getQueryState(queryKeys.auth.tenantAccess("sst"))?.isInvalidated).toBe(true);
      unbind();
    });
    it("schedules snapshot refetch from server lifetime (expiresAt - issuedAt) and clamps to min/max bounds", () => {
      const now = Date.parse("2026-12-14T10:00:00.000Z");
      const fiveMinSnapshot: AccessSnapshotDto = {
        ...createValidSnapshot(),
        issuedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 5 * 60_000).toISOString(),
      };
      expect(computeAccessSnapshotRefetchInterval(fiveMinSnapshot, undefined, now, now)).toBe(
        270_000
      );

      const nearExpirySnapshot: AccessSnapshotDto = {
        ...createValidSnapshot(),
        issuedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 10_000).toISOString(),
      };
      expect(computeAccessSnapshotRefetchInterval(nearExpirySnapshot, undefined, now, now)).toBe(
        30_000
      );

      const farFutureSnapshot: AccessSnapshotDto = {
        ...createValidSnapshot(),
        issuedAt: new Date(now).toISOString(),
        expiresAt: "2099-01-01T00:00:00.000Z",
      };
      expect(computeAccessSnapshotRefetchInterval(farFutureSnapshot, undefined, now, now)).toBe(
        60 * 60 * 1000
      );
      expect(computeAccessSnapshotRefetchInterval(undefined, undefined, now, now)).toBe(false);
    });
  });

  describe("edge cases", () => {
    it("allows access and schedules 4m30s refresh when client clock is 10 minutes ahead of server", () => {
      vi.useFakeTimers();
      const serverNow = Date.parse("2026-12-14T10:00:00.000Z");
      const clientNow = serverNow + 10 * 60_000;
      vi.setSystemTime(clientNow);

      const serverSnapshot: AccessSnapshotDto = {
        ...createValidSnapshot(),
        issuedAt: new Date(serverNow).toISOString(),
        expiresAt: new Date(serverNow + 5 * 60_000).toISOString(),
      };

      expect(getAccessSnapshotRemainingMs(serverSnapshot, clientNow, clientNow)).toBe(300_000);
      expect(getAccessSnapshotRemainingMs(serverSnapshot, clientNow, clientNow + 5 * 60_000)).toBe(
        0
      );
      expect(
        computeAccessSnapshotRefetchInterval(serverSnapshot, undefined, clientNow, clientNow)
      ).toBe(270_000);

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      queryClient.setQueryData(queryKeys.account.access(), serverSnapshot, {
        updatedAt: clientNow,
      });

      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(Probe),
            React.createElement(
              Can,
              {
                permission: "tenant:read",
                scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
                fallback: React.createElement("span", null, "blocked"),
              },
              React.createElement("span", null, "visible")
            )
          )
        )
      );

      expect(html).toContain("loading=false;allowed=true;reason=none");
      expect(html).toContain("visible");
      expect(html).not.toContain("blocked");
    });

    it("shows loading state (never expired denial) when cached snapshot has zero/invalid lifetime", () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const expiredSnapshot: AccessSnapshotDto = {
        ...createValidSnapshot(),
        issuedAt: "2026-01-01T00:05:00.000Z",
        expiresAt: "2026-01-01T00:05:00.000Z",
      };
      queryClient.setQueryData(queryKeys.account.access(), expiredSnapshot);

      const html = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(Probe),
            React.createElement(
              Can,
              {
                permission: "tenant:read",
                scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
                fallback: React.createElement("span", null, "blocked"),
              },
              React.createElement("span", null, "visible")
            )
          )
        )
      );

      expect(html).toContain("loading=true;allowed=false;reason=loading");
      expect(html).not.toContain("reason=expired");
      expect(html).toContain("blocked");
      expect(html).not.toContain("visible");
    });
    it("separates query keys per tenant slug, keeps mock mode universal, and returns none on 404", () => {
      expect(queryKeys.auth.tenantAccess("sst")).not.toEqual(queryKeys.auth.tenantAccess("apex"));
      expect(queryKeys.auth.tenantAccess("sst")).not.toEqual(queryKeys.account.access());

      expect(
        resolveAccessSnapshotSource({
          apiMode: "mock",
          pathname: "/office/sst/chittagong-store/orders",
        })
      ).toEqual({ kind: "universal" });

      expect(
        resolveAccessSnapshotSource({
          apiMode: "http",
          pathname: "/office/sst/chittagong-store/orders",
          tenantAccessContext: { isPending: true, error: null, data: undefined },
        })
      ).toEqual({ kind: "pending", tenantSlug: "sst" });

      expect(
        resolveAccessSnapshotSource({
          apiMode: "http",
          pathname: "/office/unknown-shop/chittagong-store/orders",
          tenantAccessContext: {
            isPending: false,
            error: new ApiError({ status: 404, code: "TENANT_NOT_FOUND", message: "Not found" }),
            data: undefined,
          },
        })
      ).toEqual({ kind: "none" });

      expect(
        resolveAccessSnapshotSource({
          apiMode: "http",
          pathname: "/office/sst/chittagong-store/orders",
          tenantAccessContext: {
            isPending: false,
            error: new ApiError({
              status: 403,
              code: "PLATFORM_ADMIN_CUSTOMER_ACCESS_DENIED",
              message: "Admin",
            }),
            data: undefined,
          },
        })
      ).toEqual({ kind: "universal" });
    });

    it("does not invalidate /me/access or /t/{slug}/me/access when it returns 403", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(queryKeys.account.access(), createValidSnapshot());
      queryClient.setQueryData(queryKeys.auth.tenantAccess("sst"), createValidSnapshot());
      const unbind = bindAccessRefreshOnForbidden(queryClient, () => ({
        kind: "tenant-member",
        tenantSlug: "sst",
      }));

      server.use(
        http.get(`${TEST_API_BASE_URL}/me/access`, () =>
          HttpResponse.json(
            { error: { code: "FORBIDDEN", message: "Forbidden", requestId: "req_403_self" } },
            { status: 403 }
          )
        ),
        http.get(`${TEST_API_BASE_URL}/t/sst/me/access`, () =>
          HttpResponse.json(
            { error: { code: "FORBIDDEN", message: "Forbidden", requestId: "req_403_t_self" } },
            { status: 403 }
          )
        )
      );

      await expect(api.account.getAccessSnapshot()).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
      await expect(api.auth.getTenantAccessSnapshot("sst")).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });

      expect(queryClient.getQueryState(queryKeys.account.access())?.isInvalidated).toBe(false);
      expect(queryClient.getQueryState(queryKeys.auth.tenantAccess("sst"))?.isInvalidated).toBe(
        false
      );
      unbind();
    });

    it("redirects to sign-in with return path on 401 and skips public auth paths", async () => {
      const navigated: string[] = [];
      let currentPath = "/office/sst/chittagong-store/orders";
      let hadSession = true;
      const unbind = bindRedirectOnUnauthorized(
        () => currentPath,
        (url) => navigated.push(url),
        {
          hasHadSession: () => hadSession,
          onRedirect: () => {
            hadSession = false;
          },
        }
      );

      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Session expired", requestId: "req_401" } },
            { status: 401 }
          )
        )
      );

      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toEqual([
        "/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders&reason=session_expired",
      ]);

      hadSession = true;
      currentPath = "/t/sst/workspace";
      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated[1]).toBe("/t/sst/sign-in?next=%2Ft%2Fsst%2Fworkspace&reason=session_expired");

      currentPath = "/sign-in";
      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toHaveLength(2);

      unbind();
    });

    it("omits reason=session_expired when 401 occurs without a prior session and ignores 401 during sign-out", async () => {
      const navigated: string[] = [];
      let signingOut = false;
      const unbind = bindRedirectOnUnauthorized(
        () => "/platform/tenants",
        (url) => navigated.push(url),
        {
          hasHadSession: () => false,
          isSigningOut: () => signingOut,
        }
      );

      server.use(
        http.get(`${TEST_API_BASE_URL}/platform/tenants`, () =>
          HttpResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Not signed in", requestId: "req_anon_401" } },
            { status: 401 }
          )
        )
      );

      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toEqual(["/sign-in?next=%2Fplatform%2Ftenants"]);

      signingOut = true;
      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toHaveLength(1);

      unbind();
    });
  });

  describe("error cases", () => {
    it("fails closed with reason 'loading' when rendered outside AccessProvider or before data loads", () => {
      const outsideHtml = renderToStaticMarkup(React.createElement(Probe));
      expect(outsideHtml).toContain("loading=true;allowed=false;reason=loading");

      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const loadingHtml = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(
            AccessProvider,
            null,
            React.createElement(Probe),
            React.createElement(
              Can,
              {
                permission: "tenant:read",
                scope: { type: "tenant", tenantId: SEED_IDS.tenant.sst },
                fallback: React.createElement("span", null, "blocked"),
              },
              React.createElement("span", null, "visible")
            )
          )
        )
      );

      expect(loadingHtml).toContain("loading=true;allowed=false;reason=loading");
      expect(loadingHtml).toContain("blocked");
      expect(loadingHtml).not.toContain("visible");
    });

    it("ignores 401 from non-active snapshot source and redirects expired member session to /t/{slug}/sign-in", async () => {
      const navigated: string[] = [];
      let activeSource: ReturnType<typeof resolveAccessSnapshotSource> = {
        kind: "tenant-member",
        tenantSlug: "sst",
      };
      const unbind = bindRedirectOnUnauthorized(
        () => "/office/sst/chittagong-store/orders",
        (url) => navigated.push(url),
        {
          getActiveSource: () => activeSource,
          hasHadSession: () => true,
        }
      );

      server.use(
        http.get(`${TEST_API_BASE_URL}/me/access`, () =>
          HttpResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Universal 401", requestId: "req_u_401" } },
            { status: 401 }
          )
        ),
        http.get(`${TEST_API_BASE_URL}/t/:tenantSlug/me/access`, () =>
          HttpResponse.json(
            { error: { code: "UNAUTHORIZED", message: "Member 401", requestId: "req_m_401" } },
            { status: 401 }
          )
        )
      );

      // Member session active: universal /me/access 401 must not redirect.
      await expect(api.account.getAccessSnapshot()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toEqual([]);

      // Member session expired: /t/sst/me/access 401 redirects to /t/sst/sign-in?next=...
      await expect(api.auth.getTenantAccessSnapshot("sst")).rejects.toMatchObject({ status: 401 });
      expect(navigated).toEqual([
        "/t/sst/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders&reason=session_expired",
      ]);

      // Universal session active: /t/sst/me/access 401 must not redirect.
      activeSource = { kind: "universal" };
      await expect(api.auth.getTenantAccessSnapshot("sst")).rejects.toMatchObject({ status: 401 });
      expect(navigated).toHaveLength(1);

      unbind();
    });

    it("retries snapshot 5xx/network errors up to 2 times, stops polling on 401/403, and denies only after refetch fails", () => {
      const serverErr = new ApiError({ status: 503, code: "UNAVAILABLE", message: "Down" });
      const netErr = new ApiError({
        status: 0,
        code: CLIENT_ERROR_CODES.network,
        message: "Network",
      });
      const authErr = new ApiError({ status: 401, code: "UNAUTHORIZED", message: "Expired" });
      const forbiddenErr = new ApiError({ status: 403, code: "FORBIDDEN", message: "Denied" });

      expect(shouldRetryAccessSnapshot(0, serverErr)).toBe(true);
      expect(shouldRetryAccessSnapshot(1, netErr)).toBe(true);
      expect(shouldRetryAccessSnapshot(2, serverErr)).toBe(false);
      expect(shouldRetryAccessSnapshot(0, authErr)).toBe(false);
      expect(shouldRetryAccessSnapshot(0, forbiddenErr)).toBe(false);

      const snapshot = createValidSnapshot();
      const nowMs = Date.now();
      expect(computeAccessSnapshotRefetchInterval(snapshot, authErr, nowMs, nowMs)).toBe(false);
      expect(computeAccessSnapshotRefetchInterval(snapshot, forbiddenErr, nowMs, nowMs)).toBe(false);
      expect(computeAccessSnapshotRefetchInterval(snapshot, serverErr, nowMs, nowMs)).toBeTypeOf(
        "number"
      );

      // Once an expired snapshot's refetch fails with 5xx (query has error), AccessProvider exposes error + expired denial.
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const expiredSnapshot: AccessSnapshotDto = {
        ...snapshot,
        issuedAt: "2026-01-01T00:05:00.000Z",
        expiresAt: "2026-01-01T00:05:00.000Z",
      };
      queryClient.setQueryData(queryKeys.account.access(), expiredSnapshot);
      const query = queryClient.getQueryCache().find({ queryKey: queryKeys.account.access() });
      query?.setState({
        status: "error",
        error: serverErr,
        fetchStatus: "idle",
      });

      const failedHtml = renderToStaticMarkup(
        React.createElement(
          QueryClientProvider,
          { client: queryClient },
          React.createElement(AccessProvider, null, React.createElement(Probe))
        )
      );
      expect(failedHtml).toContain("loading=false;allowed=false;reason=expired");
    });
  });
});
