import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { apiFetch } from "../client";
import { ApiError, CLIENT_ERROR_CODES } from "../errors";
import { shouldRetry } from "../query-client";
import { server } from "@/mocks/node";
import { TEST_API_BASE_URL, setupMockApi } from "@/mocks/__tests__/helpers";

setupMockApi();

const PingSchema = z.object({ ok: z.literal(true) });

function respondWith(resolver: () => Response | Promise<Response>) {
  server.use(http.all(`${TEST_API_BASE_URL}/test/ping`, resolver));
}

describe("apiFetch", () => {
  describe("happy paths", () => {
    it("parses a 2xx body with the contract schema", async () => {
      respondWith(() => HttpResponse.json({ ok: true }));
      await expect(apiFetch("/test/ping", { schema: PingSchema })).resolves.toEqual({ ok: true });
    });

    it("sends query parameters and a JSON body", async () => {
      let seen: { url: string; body: unknown; type: string | null } | null = null;
      server.use(
        http.post(`${TEST_API_BASE_URL}/test/ping`, async ({ request }) => {
          seen = {
            url: request.url,
            body: await request.json(),
            type: request.headers.get("content-type"),
          };
          return HttpResponse.json({ ok: true });
        })
      );
      await apiFetch("/test/ping", {
        method: "POST",
        query: { page: 2, skip: undefined, q: "বাংলা" },
        body: { name: "x" },
        schema: PingSchema,
      });
      expect(seen).toEqual({
        url: `${TEST_API_BASE_URL}/test/ping?page=2&q=${encodeURIComponent("বাংলা")}`,
        body: { name: "x" },
        type: "application/json",
      });
    });

    it("carries the qrew1 error envelope on ApiError", async () => {
      respondWith(() =>
        HttpResponse.json(
          {
            error: {
              code: "PLAN_NAME_TAKEN",
              message: "Taken",
              details: [{ field: "name", message: "Taken" }],
              requestId: "req_1",
            },
          },
          { status: 409 }
        )
      );
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 409,
        code: "PLAN_NAME_TAKEN",
        message: "Taken",
        details: [{ field: "name", message: "Taken" }],
        requestId: "req_1",
      });
    });
  });

  describe("edge cases", () => {
    it("resolves undefined for a 204 with `schema: null`", async () => {
      respondWith(() => new HttpResponse(null, { status: 204 }));
      await expect(
        apiFetch("/test/ping", { method: "DELETE", schema: null })
      ).resolves.toBeUndefined();
    });

    it("retries a network error once and nothing else", () => {
      const network = new ApiError({ status: 0, code: CLIENT_ERROR_CODES.network, message: "x" });
      const server500 = new ApiError({ status: 500, code: "INTERNAL_ERROR", message: "x" });
      expect(shouldRetry(0, network)).toBe(true);
      expect(shouldRetry(1, network)).toBe(false);
      expect(shouldRetry(0, server500)).toBe(false);
      expect(shouldRetry(0, new Error("plain"))).toBe(false);
    });
  });

  describe("error cases", () => {
    it("does not typecheck without a schema", () => {
      // Never called: `pnpm typecheck` fails if any of these starts to compile.
      const withoutSchema = () => [
        // @ts-expect-error the request is required
        apiFetch("/test/ping"),
        // @ts-expect-error `schema` is required
        apiFetch("/test/ping", { method: "DELETE" }),
        // @ts-expect-error `undefined` is not a way to skip it; use `null`
        apiFetch("/test/ping", { schema: undefined }),
      ];
      expect(withoutSchema).toBeTypeOf("function");
    });

    it("rejects with INVALID_RESPONSE when a 2xx body breaks the contract", async () => {
      respondWith(() => HttpResponse.json({ ok: "yes" }));
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 200,
        code: CLIENT_ERROR_CODES.invalidResponse,
        details: [expect.objectContaining({ field: "ok" })],
      });
    });

    it("rejects with INVALID_RESPONSE when the body is not JSON", async () => {
      respondWith(() => new HttpResponse("<html>oops</html>", { status: 200 }));
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
    });

    it("rejects with INVALID_RESPONSE when an error has no envelope", async () => {
      respondWith(() => HttpResponse.json({ message: "nope" }, { status: 502 }));
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 502,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
    });

    it("rejects with NETWORK_ERROR when no response arrives", async () => {
      respondWith(() => HttpResponse.error());
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 0,
        code: CLIENT_ERROR_CODES.network,
      });
    });
  });
});
