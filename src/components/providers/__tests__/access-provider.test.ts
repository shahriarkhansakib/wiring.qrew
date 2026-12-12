import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, queryKeys, setOnForbidden, setOnUnauthorized } from "@/api";
import { type AccessSnapshotDto } from "@/contracts";
import { SEED_IDS } from "@/lib/seed-ids";
import { server } from "@/mocks/node";
import { setupMockApi, TEST_API_BASE_URL } from "@/mocks/__tests__/helpers";
import {
  AccessProvider,
  bindAccessRefreshOnForbidden,
  bindRedirectOnUnauthorized,
  Can,
  useAccess,
  useCan,
} from "../AccessProvider";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
  }),
}));

setupMockApi();

afterEach(() => {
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
  });

  describe("edge cases", () => {
    it("does not invalidate /me/access when /me/access itself returns 403", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(queryKeys.account.access(), createValidSnapshot());
      const unbind = bindAccessRefreshOnForbidden(queryClient);

      server.use(
        http.get(`${TEST_API_BASE_URL}/me/access`, () =>
          HttpResponse.json(
            { error: { code: "FORBIDDEN", message: "Forbidden", requestId: "req_403_self" } },
            { status: 403 }
          )
        )
      );

      await expect(api.account.getAccessSnapshot()).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });

      expect(queryClient.getQueryState(queryKeys.account.access())?.isInvalidated).toBe(false);
      unbind();
    });

    it("redirects to sign-in with return path on 401 and skips public auth paths", async () => {
      const navigated: string[] = [];
      let currentPath = "/office/sst/chittagong-store/orders";
      const unbind = bindRedirectOnUnauthorized(
        () => currentPath,
        (url) => navigated.push(url)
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
      expect(navigated).toEqual(["/sign-in?next=%2Foffice%2Fsst%2Fchittagong-store%2Forders"]);

      currentPath = "/t/sst/workspace";
      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated[1]).toBe("/t/sst/sign-in?next=%2Ft%2Fsst%2Fworkspace");

      currentPath = "/sign-in";
      await expect(api.platform.tenants.list()).rejects.toMatchObject({ status: 401 });
      expect(navigated).toHaveLength(2);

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
  });
});
