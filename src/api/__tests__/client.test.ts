import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiFetch, apiFetchBinary, apiUploadPresigned, setOnForbidden, setOnUnauthorized } from "../client";
import { ApiError, CLIENT_ERROR_CODES } from "../errors";
import { shouldRetry } from "../query-client";
import { server } from "@/mocks/node";
import { TEST_API_BASE_URL, setupMockApi } from "@/mocks/__tests__/helpers";

setupMockApi();

afterEach(() => {
  setOnUnauthorized(null);
  setOnForbidden(null);
  vi.restoreAllMocks();
});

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

    it("sends credentials: include on fetch requests", async () => {
      respondWith(() => HttpResponse.json({ ok: true }));
      const fetchSpy = vi.spyOn(globalThis, "fetch");

      await apiFetch("/test/ping", { schema: PingSchema });

      expect(fetchSpy).toHaveBeenCalledWith(
        `${TEST_API_BASE_URL}/test/ping`,
        expect.objectContaining({ credentials: "include" })
      );
    });

    it("invokes onUnauthorized with typed ApiError on 401 and supports unsubscribe", async () => {
      const listener = vi.fn();
      const unsubscribe = setOnUnauthorized(listener);

      respondWith(() =>
        HttpResponse.json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Session expired",
              requestId: "req_401",
            },
          },
          { status: 401 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        code: "UNAUTHORIZED",
        message: "Session expired",
        requestId: "req_401",
      });

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0]?.[0]).toBeInstanceOf(ApiError);
      expect(listener.mock.calls[0]?.[0]).toMatchObject({
        status: 401,
        code: "UNAUTHORIZED",
      });
      expect(listener.mock.calls[0]?.[1]).toEqual({ path: "/test/ping" });

      unsubscribe();
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 401,
      });
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it("invokes onForbidden with typed ApiError and path on 403 and supports unsubscribe", async () => {
      const listener = vi.fn();
      const unsubscribe = setOnForbidden(listener);

      respondWith(() =>
        HttpResponse.json(
          {
            error: {
              code: "FORBIDDEN",
              message: "Insufficient permissions",
              requestId: "req_403_happy",
            },
          },
          { status: 403 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 403,
        code: "FORBIDDEN",
        message: "Insufficient permissions",
        requestId: "req_403_happy",
      });

      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0]?.[0]).toBeInstanceOf(ApiError);
      expect(listener.mock.calls[0]?.[1]).toEqual({ path: "/test/ping" });

      unsubscribe();
      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 403,
      });
      expect(listener).toHaveBeenCalledTimes(1);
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

    it("does not invoke onUnauthorized for non-401 error responses", async () => {
      const listener = vi.fn();
      setOnUnauthorized(listener);

      respondWith(() =>
        HttpResponse.json(
          { error: { code: "FORBIDDEN", message: "Nope", requestId: "req_403" } },
          { status: 403 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
      expect(listener).not.toHaveBeenCalled();
    });

    it("still rejects with ApiError even if the onUnauthorized listener throws", async () => {
      setOnUnauthorized(() => {
        throw new Error("listener crashed");
      });
      respondWith(() =>
        HttpResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Expired", requestId: "req_401_throw" } },
          { status: 401 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        code: "UNAUTHORIZED",
      });
    });

    it("does not invoke onForbidden for non-403 error responses", async () => {
      const listener = vi.fn();
      setOnForbidden(listener);

      respondWith(() =>
        HttpResponse.json(
          { error: { code: "UNAUTHORIZED", message: "Nope", requestId: "req_401_nf" } },
          { status: 401 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        status: 401,
      });
      expect(listener).not.toHaveBeenCalled();
    });

    it("still rejects with ApiError even if the onForbidden listener throws", async () => {
      setOnForbidden(() => {
        throw new Error("forbidden listener crashed");
      });
      respondWith(() =>
        HttpResponse.json(
          { error: { code: "FORBIDDEN", message: "Denied", requestId: "req_403_throw" } },
          { status: 403 }
        )
      );

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 403,
        code: "FORBIDDEN",
      });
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

    it("rejects with INVALID_RESPONSE and triggers onUnauthorized on malformed 401 JSON", async () => {
      const listener = vi.fn();
      setOnUnauthorized(listener);
      respondWith(() => HttpResponse.json({ message: "bad session" }, { status: 401 }));

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0]?.[0]).toMatchObject({
        status: 401,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
    });

    it("rejects with INVALID_RESPONSE and triggers onUnauthorized on non-JSON 401 body", async () => {
      const listener = vi.fn();
      setOnUnauthorized(listener);
      respondWith(() => new HttpResponse("<html>Unauthorized</html>", { status: 401 }));

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 401,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0]?.[0]).toMatchObject({
        status: 401,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
    });

    it("rejects with INVALID_RESPONSE and triggers onForbidden on non-JSON 403 body", async () => {
      const listener = vi.fn();
      setOnForbidden(listener);
      respondWith(() => new HttpResponse("<html>Forbidden</html>", { status: 403 }));

      await expect(apiFetch("/test/ping", { schema: PingSchema })).rejects.toMatchObject({
        name: "ApiError",
        status: 403,
        code: CLIENT_ERROR_CODES.invalidResponse,
      });
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener.mock.calls[0]?.[1]).toEqual({ path: "/test/ping" });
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

describe("apiUploadPresigned", () => {
  describe("happy paths", () => {
    it("PUTs the file with only Content-Type and without credentials", async () => {
      let seen: { headers: Headers; method: string } | null = null;
      server.use(
        http.put("http://storage.test/bucket/key.jpg", ({ request }) => {
          seen = { headers: request.headers, method: request.method };
          return new HttpResponse(null, { status: 200 });
        })
      );
      const spy = vi.spyOn(globalThis, "fetch");
      await apiUploadPresigned("http://storage.test/bucket/key.jpg", new Blob(["x"]), {
        "content-type": "image/jpeg",
        Authorization: "Bearer secret",
        "X-Other": "1",
      });
      expect(seen!.method).toBe("PUT");
      expect(seen!.headers.get("content-type")).toBe("image/jpeg");
      expect(seen!.headers.get("authorization")).toBeNull();
      expect(seen!.headers.get("x-other")).toBeNull();
      expect(spy.mock.calls[0]![1]).toMatchObject({ credentials: "omit" });
    });
  });

  describe("error cases", () => {
    it("refuses an upload URL that is not https or a local host, without sending the file", async () => {
      const spy = vi.spyOn(globalThis, "fetch");
      for (const url of ["ftp://storage.example/key", "http://storage.example/key", "not a url", "javascript:alert(1)"]) {
        await expect(apiUploadPresigned(url, new Blob(["x"]))).rejects.toMatchObject({
          code: CLIENT_ERROR_CODES.invalidResponse,
        });
      }
      expect(spy).not.toHaveBeenCalled();
    });

    it("turns a plain 403 from storage into an ApiError with the status", async () => {
      server.use(
        http.put("http://storage.test/bucket/key.jpg", () => new HttpResponse("Forbidden", { status: 403 }))
      );
      await expect(
        apiUploadPresigned("http://storage.test/bucket/key.jpg", new Blob(["x"]))
      ).rejects.toMatchObject({ status: 403 });
    });
  });
});

describe("apiFetchBinary", () => {
  describe("happy paths", () => {
    it("returns the binary blob, content type, and parsed filename", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/test/file`, () =>
          new HttpResponse(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": 'attachment; filename="INV-0001.pdf"',
            },
          })
        )
      );
      const res = await apiFetchBinary("/test/file", { accept: "application/pdf" });
      expect(res.filename).toBe("INV-0001.pdf");
      expect(res.contentType).toBe("application/pdf");
      expect(res.blob.size).toBe(4);
    });
  });

  describe("edge cases", () => {
    it("prefers UTF-8 filename* over ASCII fallback", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/test/file`, () =>
          new HttpResponse(new Uint8Array([1, 2]), {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "Content-Disposition": `attachment; filename="____.pdf"; filename*=UTF-8''${encodeURIComponent("চালান-১.pdf")}`,
            },
          })
        )
      );
      const res = await apiFetchBinary("/test/file", { query: { revision: 2 } });
      expect(res.filename).toBe("চালান-১.pdf");
    });

    it("returns null filename when Content-Disposition is missing", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/test/file`, () =>
          new HttpResponse(new Uint8Array([1]), { status: 200 })
        )
      );
      const res = await apiFetchBinary("/test/file");
      expect(res.filename).toBeNull();
    });
  });

  describe("error cases", () => {
    it("parses JSON ApiError envelope on non-2xx responses", async () => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/test/file`, () =>
          HttpResponse.json(
            {
              error: {
                code: "INVOICE_NOT_PRINTABLE",
                message: "Cannot export",
                requestId: "req_1",
              },
            },
            { status: 409 }
          )
        )
      );
      await expect(apiFetchBinary("/test/file")).rejects.toMatchObject({
        status: 409,
        code: "INVOICE_NOT_PRINTABLE",
        message: "Cannot export",
      });
    });

    it("rejects with NETWORK_ERROR when no response arrives", async () => {
      server.use(http.get(`${TEST_API_BASE_URL}/test/file`, () => HttpResponse.error()));
      await expect(apiFetchBinary("/test/file")).rejects.toMatchObject({
        status: 0,
        code: CLIENT_ERROR_CODES.network,
      });
    });
  });
});
