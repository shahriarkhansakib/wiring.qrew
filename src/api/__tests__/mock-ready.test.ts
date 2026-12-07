import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlatformTenantListResponseSchema } from "@/contracts";

const { startMockWorker } = vi.hoisted(() => ({ startMockWorker: vi.fn() }));

vi.mock("@/mocks/browser", () => ({ startMockWorker }));

/** Fresh modules per test, so the memoized promise starts empty. */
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
  vi.unstubAllGlobals();
});

describe("ensureMockReady (mock mode)", () => {
  describe("happy paths", () => {
    it("starts the MSW worker once and reuses the promise", async () => {
      startMockWorker.mockResolvedValue(undefined);
      const { ensureMockReady } = await loadModules();

      await Promise.all([ensureMockReady(), ensureMockReady()]);
      await ensureMockReady();

      expect(startMockWorker).toHaveBeenCalledTimes(1);
    });
  });

  describe("edge cases", () => {
    it("does nothing outside the browser (server rendering, Vitest)", async () => {
      vi.unstubAllGlobals();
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

      await expect(apiFetch("/platform/tenants", { schema: PlatformTenantListResponseSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 0,
        code: "MOCK_UNAVAILABLE",
      });
    });
  });
});
