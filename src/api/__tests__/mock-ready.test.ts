import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformTenantListResponseSchema } from "@/contracts";

const { startMockWorker } = vi.hoisted(() => ({ startMockWorker: vi.fn() }));

vi.mock("@/mocks/browser", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/mocks/browser")>();
  return {
    ...actual,
    startMockWorker,
  };
});

/** Fresh modules per test, so the memoized promise starts empty and env vars re-evaluate. */
async function loadModules() {
  vi.resetModules();
  const { ensureMockReady } = await import("../mock-ready");
  const { apiFetch } = await import("../client");
  return { ensureMockReady, apiFetch };
}

beforeEach(() => {
  startMockWorker.mockReset();
  vi.stubGlobal("window", {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("ensureMockReady (mock mode)", () => {
  describe("happy paths", () => {
    it("starts the MSW worker once with empty passthrough prefixes in mock mode", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "mock");
      vi.stubEnv("NEXT_PUBLIC_HTTP_PASSTHROUGH", "/api/v1/me");
      startMockWorker.mockResolvedValue(undefined);
      const { ensureMockReady } = await loadModules();

      await Promise.all([ensureMockReady(), ensureMockReady()]);
      await ensureMockReady();

      expect(startMockWorker).toHaveBeenCalledTimes(1);
      expect(startMockWorker).toHaveBeenCalledWith("", []);
    });

    it("passes parsed passthrough prefixes to startMockWorker in hybrid mode", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "hybrid");
      vi.stubEnv("NEXT_PUBLIC_HTTP_PASSTHROUGH", " /api/v1/me , /api/v1/tenants/ ");
      startMockWorker.mockResolvedValue(undefined);
      const { ensureMockReady } = await loadModules();

      await ensureMockReady();

      expect(startMockWorker).toHaveBeenCalledTimes(1);
      expect(startMockWorker).toHaveBeenCalledWith("", ["/api/v1/me", "/api/v1/tenants"]);
    });

    it("bypasses matching prefixes in createHybridPassthroughHandlers while mocking others", async () => {
      const { createHybridPassthroughHandlers } = await import("@/mocks/browser");
      const mockHandler = http.all("*/api/v1/*", ({ request }) =>
        HttpResponse.json({ mocked: new URL(request.url).pathname })
      );
      const passthroughHandlers = createHybridPassthroughHandlers([
        "/api/v1/me",
        "/api/v1/tenants",
      ]);

      const testServer = setupServer(...passthroughHandlers, mockHandler);
      testServer.listen({ onUnhandledRequest: "bypass" });

      try {
        // Unmatched path stays mocked by MSW without falling through.
        const mockedRes = await fetch("http://localhost/api/v1/platform/tenants");
        expect(await mockedRes.json()).toEqual({ mocked: "/api/v1/platform/tenants" });

        // Segment-bounded non-match (/api/v1/tenants-extra) stays mocked.
        const extraRes = await fetch("http://localhost/api/v1/tenants-extra");
        expect(await extraRes.json()).toEqual({ mocked: "/api/v1/tenants-extra" });

        // Matching prefixes resolve with MSW's passthrough() signal (skipping mockHandler).
        const meRun = await passthroughHandlers[0].run({
          request: new Request("http://localhost/api/v1/me"),
          requestId: "req-me",
        });
        expect(meRun?.response?.headers.get("x-msw-intention")).toBe("passthrough");

        const tenantChildRun = await passthroughHandlers[0].run({
          request: new Request("http://localhost/api/v1/tenants/123"),
          requestId: "req-tenant-child",
        });
        expect(tenantChildRun?.response?.headers.get("x-msw-intention")).toBe("passthrough");

        // Unmatched path does not trigger passthrough().
        const unmatchedRun = await passthroughHandlers[0].run({
          request: new Request("http://localhost/api/v1/platform/tenants"),
          requestId: "req-unmatched",
        });
        expect(unmatchedRun?.response).toBeUndefined();
      } finally {
        testServer.close();
      }
    });
  });

  describe("edge cases", () => {
    it("does nothing outside the browser (server rendering, Vitest)", async () => {
      vi.unstubAllGlobals();
      const { ensureMockReady } = await loadModules();

      await ensureMockReady();

      expect(startMockWorker).not.toHaveBeenCalled();
    });

    it("never imports or starts MSW in http mode", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_MODE", "http");
      const { ensureMockReady } = await loadModules();

      await ensureMockReady();

      expect(startMockWorker).not.toHaveBeenCalled();
    });
  });

  describe("error cases", () => {
    it("forgets a failed start, so the next call tries again", async () => {
      startMockWorker.mockRejectedValueOnce(new Error("no service worker")).mockResolvedValue(
        undefined
      );
      const { ensureMockReady } = await loadModules();

      await expect(ensureMockReady()).rejects.toThrow("no service worker");
      await expect(ensureMockReady()).resolves.toBeUndefined();
      expect(startMockWorker).toHaveBeenCalledTimes(2);
    });

    it("makes apiFetch reject with MOCK_UNAVAILABLE when the worker cannot start", async () => {
      startMockWorker.mockRejectedValue(new Error("no service worker"));
      const { apiFetch } = await loadModules();

      await expect(
        apiFetch("/platform/tenants", { schema: PlatformTenantListResponseSchema })
      ).rejects.toMatchObject({
        name: "ApiError",
        status: 0,
        code: "MOCK_UNAVAILABLE",
      });
    });
  });
});
