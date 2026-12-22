import { NextRequest } from "next/server";
import { getRewrittenUrl, isRewrite } from "next/experimental/testing/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_TTL_MS,
  clearPublicHostCache,
  NOT_SET_UP_TTL_MS,
  RETRY_TTL_MS,
  STALE_MAX_MS,
} from "@/api/server/public-host";
import { CLIENT_BRAND_HEADER, CLIENT_TENANT_COOKIE, parseClientBrand } from "@/lib/client-host";
import { NOT_FOUND_PATH, PROXY_SECRET_HEADER, proxy } from "../proxy";

const HOST = "app.client.example";
const PRIMARY = {
  hostname: HOST,
  tenantSlug: "acme",
  brand: { displayName: "Acme Ltd", logoUrl: null, iconUrl: "https://cdn.example/icon.png" },
  primaryHost: HOST,
  isPrimary: true,
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const notSetUp = () =>
  json({ error: { code: "NOT_FOUND", message: "Not found", requestId: "r1" } }, 404);

const fetchMock = vi.fn<typeof fetch>();
const answer = (body: unknown) => fetchMock.mockImplementation(async () => json(body));

const get = (path: string, headers: Record<string, string> = {}, host = HOST) =>
  proxy(new NextRequest(`https://${host}${path}`, { headers: { host, ...headers } }));

beforeEach(() => {
  clearPublicHostCache();
  vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
  vi.stubEnv("QREW_BACKEND_ORIGIN", "https://api.example");
  vi.stubGlobal("fetch", fetchMock);
  answer(PRIMARY);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("client addresses", () => {
  describe("happy paths", () => {
    it("sends / on a primary address to the tenant's portal", async () => {
      const response = await get("/");

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(`https://${HOST}/t/acme`);
      expect(fetchMock.mock.calls[0][0]).toBe(`https://api.example/api/v1/public/hosts/${HOST}`);
    });

    it("serves this tenant's paths with its brand and sign-in cookie", async () => {
      const response = await get("/office/acme/main-office/orders");

      expect(isRewrite(response)).toBe(false);
      expect(response.status).toBe(200);
      expect(response.cookies.get(CLIENT_TENANT_COOKIE)?.value).toBe("acme");
      expect(
        parseClientBrand(response.headers.get(`x-middleware-request-${CLIENT_BRAND_HEADER}`)),
      ).toEqual({ name: "Acme Ltd", iconUrl: "https://cdn.example/icon.png" });
    });

    it("redirects a secondary address to the primary, keeping path and query", async () => {
      answer({ ...PRIMARY, primaryHost: "app.primary.example", isPrimary: false });

      const response = await get("/t/acme/sign-in?next=%2Ftenant%2Facme%2Foverview");

      expect(response.status).toBe(308);
      expect(response.headers.get("location")).toBe(
        "https://app.primary.example/t/acme/sign-in?next=%2Ftenant%2Facme%2Foverview",
      );
      expect(response.headers.get("cache-control")).toBe("no-store");
    });

    it.each([HOST, "wiring-qrew.vercel.app"])(
      "sends the proxy secret on the company sign-in routes of %s, over the caller's",
      async (host) => {
        vi.stubEnv("QREW_PROXY_SHARED_SECRET", "real-secret");

        for (const path of [
          "/api/v1/t/acme/auth/login",
          "/api/v1/t/acme/auth/reset-password",
          "/api/v1/t/acme/invitations/accept",
        ]) {
          const response = await get(path, { [PROXY_SECRET_HEADER]: "attacker" }, host);
          expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`), path).toBe(
            "real-secret",
          );
        }
      },
    );

    it("answers /favicon.ico with the brand's icon", async () => {
      const response = await get("/favicon.ico");

      expect(response.headers.get("location")).toBe("https://cdn.example/icon.png");
    });
  });

  describe("edge cases", () => {
    it("leaves Qrew's own addresses alone, without a lookup", async () => {
      for (const host of ["wiring-qrew.vercel.app", "localhost:3000", "127.0.0.1:3000"]) {
        const response = await get("/platform/overview", {}, host);
        expect(response.status, host).toBe(200);
        expect(isRewrite(response), host).toBe(false);
      }
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("drops a brand header sent to a Qrew address", async () => {
      const response = await get("/", { [CLIENT_BRAND_HEADER]: "x" }, "wiring-qrew.vercel.app");

      expect(response.headers.get(`x-middleware-request-${CLIENT_BRAND_HEADER}`)).toBeNull();
      expect(response.headers.get("x-middleware-override-headers")).not.toBeNull();
    });

    it("looks a host up once while the answer is fresh, and again after", async () => {
      vi.useFakeTimers();

      await Promise.all([get("/t/acme"), get("/profile")]);
      await get("/t/acme");
      expect(fetchMock).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(ACTIVE_TTL_MS + 1);
      await get("/t/acme");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it.each([HOST, "wiring-qrew.vercel.app"])(
      "keeps the secret off other tenant routes and strips a caller's when unset, on %s",
      async (host) => {
        vi.stubEnv("QREW_PROXY_SHARED_SECRET", "real-secret");
        for (const path of ["/api/v1/t/acme/access-context", "/api/v1/t/acme/invitations/preview"]) {
          const response = await get(path, {}, host);
          expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
        }

        vi.stubEnv("QREW_PROXY_SHARED_SECRET", "");
        const response = await get(
          "/api/v1/t/acme/auth/login",
          { [PROXY_SECRET_HEADER]: "attacker" },
          host,
        );
        expect(response.headers.get("x-middleware-override-headers")).not.toBeNull();
        expect(response.headers.get(`x-middleware-request-${PROXY_SECRET_HEADER}`)).toBeNull();
      },
    );

    it.each([
      ["a timeout", () => Promise.reject(new DOMException("Timed out", "TimeoutError"))],
      ["a 429", async () => json({ error: { code: "RATE_LIMITED", message: "x", requestId: "r" } }, 429)],
      ["a 500", async () => json({}, 500)],
    ])("keeps serving the last good answer through %s, and retries soon", async (_, respond) => {
      vi.useFakeTimers();
      await get("/t/acme");
      vi.advanceTimersByTime(ACTIVE_TTL_MS + 1);
      fetchMock.mockImplementation(respond);

      expect((await get("/t/acme")).status).toBe(200);
      expect((await get("/t/acme")).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      vi.advanceTimersByTime(RETRY_TTL_MS + 1);
      answer({ ...PRIMARY, primaryHost: "app.primary.example", isPrimary: false });
      expect((await get("/t/acme")).status).toBe(308);
    });

    it("asks again sooner for a host that was not set up", async () => {
      vi.useFakeTimers();
      fetchMock.mockImplementationOnce(async () => notSetUp());

      expect((await get("/t/acme")).status).toBe(404);
      vi.advanceTimersByTime(NOT_SET_UP_TTL_MS + 1);
      expect((await get("/t/acme")).status).toBe(200);
    });

    it("serves an active address that has no primary yet", async () => {
      answer({ ...PRIMARY, primaryHost: null, isPrimary: false });

      expect((await get("/t/acme")).status).toBe(200);
    });
  });

  describe("error cases", () => {
    it("shows a plain page for an unknown host and calls nothing else", async () => {
      fetchMock.mockImplementation(async () => notSetUp());

      for (const path of ["/", "/t/acme/sign-in", "/api/v1/me"]) {
        const response = await get(path);
        const body = await response.text();
        expect(response.status, path).toBe(404);
        expect(body).toContain("This address isn't set up");
        expect(body).not.toMatch(/qrew|<form|<script/i);
      }
      // Only the one cached lookup.
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["the API is down", () => Promise.reject(new TypeError("fetch failed"))],
      ["the API errors", async () => json({ error: { code: "X", message: "x" } }, 500)],
      ["another server answers 404", async () => new Response("Not Found", { status: 404 })],
      ["the answer breaks the contract", async () => json({ hostname: HOST })],
    ])("shows an error page, not the app, when %s", async (_, respond) => {
      fetchMock.mockImplementation(respond);

      const response = await get("/platform/overview");

      expect(response.status).toBe(503);
      expect(isRewrite(response)).toBe(false);
      expect(await response.text()).not.toMatch(/qrew|<form|<script/i);
    });

    it("gives up on the last good answer after an hour of failures", async () => {
      vi.useFakeTimers();
      await get("/t/acme");
      fetchMock.mockImplementation(async () => json({}, 500));

      vi.advanceTimersByTime(STALE_MAX_MS - 1);
      expect((await get("/t/acme")).status).toBe(200);
      vi.advanceTimersByTime(RETRY_TTL_MS + 1);
      expect((await get("/t/acme")).status).toBe(503);
    });

    it("stops serving a removed address at once, even if lookups then fail", async () => {
      vi.useFakeTimers();
      await get("/t/acme");
      vi.advanceTimersByTime(ACTIVE_TTL_MS + 1);
      fetchMock.mockImplementation(async () => notSetUp());
      expect((await get("/t/acme")).status).toBe(404);

      vi.advanceTimersByTime(NOT_SET_UP_TTL_MS + 1);
      fetchMock.mockImplementation(async () => json({}, 500));
      expect((await get("/t/acme")).status).toBe(503);
    });

    it("does not cache a failed lookup", async () => {
      fetchMock.mockImplementationOnce(async () => json({}, 500));

      expect((await get("/t/acme")).status).toBe(503);
      expect((await get("/t/acme")).status).toBe(200);
    });

    it.each([
      "/platform/overview",
      "/super-admin/overview",
      "/admin",
      "/account/hub",
      "/sign-in",
      "/sign-up",
      "/t/other",
      "/t/other/sign-in",
      "/tenant/other/overview",
      "/office/other/main-office/orders",
      "/api/v1/platform/tenants",
      "/api/v1/t/other/access-context",
    ])("answers not found for %s, even when signed in", async (path) => {
      const response = await get(path, { cookie: "better-auth.session_token=abc" });

      expect(isRewrite(response)).toBe(true);
      expect(new URL(getRewrittenUrl(response)!).pathname).toBe(NOT_FOUND_PATH);
    });
  });
});
