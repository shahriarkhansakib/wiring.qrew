import type { z } from "zod";
import { ApiErrorSchema } from "@/contracts";
import { getApiBaseUrl, getAuthBaseUrl } from "./config";
import { ApiError, CLIENT_ERROR_CODES } from "./errors";
import { ensureMockReady } from "./mock-ready";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryValue = string | number | boolean | null | undefined;

export type UnauthorizedHandler = (error: ApiError, context: { path: string }) => void;
export type ForbiddenHandler = (error: ApiError, context: { path: string }) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let forbiddenHandler: ForbiddenHandler | null = null;

/** Registers a global listener invoked whenever `apiFetch` receives a `401` response. */
export function setOnUnauthorized(handler: UnauthorizedHandler | null): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) {
      unauthorizedHandler = null;
    }
  };
}

/** Registers a global listener invoked whenever `apiFetch` receives a `403` response. */
export function setOnForbidden(handler: ForbiddenHandler | null): () => void {
  forbiddenHandler = handler;
  return () => {
    if (forbiddenHandler === handler) {
      forbiddenHandler = null;
    }
  };
}

function notifyUnauthorized(error: ApiError, path: string): void {
  try {
    unauthorizedHandler?.(error, { path });
  } catch {
    // Ignore listener errors so the rejected ApiError always surfaces to callers.
  }
}

function notifyForbidden(error: ApiError, path: string): void {
  try {
    forbiddenHandler?.(error, { path });
  } catch {
    // Ignore listener errors so the rejected ApiError always surfaces to callers.
  }
}

export interface ApiRequest<TSchema extends z.ZodType | null> {
  method?: HttpMethod;
  query?: Record<string, QueryValue>;
  body?: unknown;
  headers?: Record<string, string>;
  /** Contract schema for the 2xx body; `null` only for endpoints that answer 204 (no body). */
  schema: TSchema;
  signal?: AbortSignal;
  /** Skip the global 401 → sign-in redirect when probing an optional session endpoint. */
  skipUnauthorizedRedirect?: boolean;
}

type ApiResult<TSchema> = TSchema extends z.ZodType ? z.infer<TSchema> : void;

function buildUrl(
  path: string,
  query?: Record<string, QueryValue>,
  baseUrl: string = getApiBaseUrl()
): string {
  const url = `${baseUrl}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  return JSON.parse(text) as unknown;
}

function parseErrorPayload(
  status: number,
  payload: unknown,
  allowFlatError: boolean
): ApiError {
  const envelope = ApiErrorSchema.safeParse(payload);
  if (envelope.success) {
    return new ApiError({
      status,
      code: envelope.data.error.code,
      message: envelope.data.error.message,
      details: envelope.data.error.details,
      requestId: envelope.data.error.requestId,
    });
  }
  // Better Auth (`/api/auth/*`) returns flat `{ code?: string, message?: string }` error payloads.
  if (allowFlatError && payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const message = typeof record.message === "string" && record.message.trim() ? record.message : null;
    const code = typeof record.code === "string" && record.code.trim() ? record.code : null;
    if (message || code) {
      return new ApiError({
        status,
        code: code ?? (status === 401 ? "INVALID_CREDENTIALS" : CLIENT_ERROR_CODES.invalidResponse),
        message: message ?? `The server answered ${status}.`,
      });
    }
  }
  return new ApiError({
    status,
    code: CLIENT_ERROR_CODES.invalidResponse,
    message: `The server answered ${status} without a valid error body.`,
    cause: envelope.error,
  });
}

async function performFetch<TSchema extends z.ZodType | null>(
  baseUrl: string,
  path: string,
  request: ApiRequest<TSchema>,
  allowFlatError: boolean
): Promise<ApiResult<TSchema>> {
  const { method = "GET", query, body, headers, schema, signal } = request;

  try {
    await ensureMockReady();
  } catch (cause) {
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.mockUnavailable,
      message: "The mock API could not start. Reload the page to try again.",
      cause,
    });
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query, baseUrl), {
      method,
      credentials: "include",
      signal,
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(headers ?? {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.network,
      message: "Could not reach the server. Check your connection and try again.",
      cause,
    });
  }

  let payload: unknown;
  try {
    payload = await readJson(response);
  } catch (cause) {
    const error = new ApiError({
      status: response.status,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: "The server sent a response that is not valid JSON.",
      cause,
    });
    if (response.status === 401) {
      if (!request.skipUnauthorizedRedirect) notifyUnauthorized(error, path);
    } else if (response.status === 403) {
      notifyForbidden(error, path);
    }
    throw error;
  }

  if (!response.ok) {
    const error = parseErrorPayload(response.status, payload, allowFlatError);
    if (response.status === 401) {
      if (!request.skipUnauthorizedRedirect) notifyUnauthorized(error, path);
    } else if (response.status === 403) {
      notifyForbidden(error, path);
    }
    throw error;
  }

  if (schema === null) {
    return undefined as ApiResult<TSchema>;
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: "The server sent data that does not match the API contract.",
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || undefined,
        message: issue.message,
        code: issue.code,
      })),
      cause: parsed.error,
    });
  }
  return parsed.data as ApiResult<TSchema>;
}

/**
 * The single way the app talks to `/api/v1`. Every response is parsed with its contract
 * schema; every failure (HTTP error, network error, malformed body) rejects with ApiError.
 */
export function apiFetch<TSchema extends z.ZodType | null>(
  path: string,
  request: ApiRequest<TSchema>
): Promise<ApiResult<TSchema>> {
  return performFetch(getApiBaseUrl(), path, request, false);
}

/** The same, against an absolute `/api/v1` base: for server code, which has no page origin. */
export function serverApiFetch<TSchema extends z.ZodType | null>(
  baseUrl: string,
  path: string,
  request: ApiRequest<TSchema>
): Promise<ApiResult<TSchema>> {
  return performFetch(baseUrl, path, request, false);
}

export interface BinaryApiRequest {
  query?: Record<string, QueryValue>;
  accept?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface BinaryApiResponse {
  readonly blob: Blob;
  readonly filename: string | null;
  readonly contentType: string | null;
}

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try { return decodeURIComponent(utf8[1].trim().replace(/^"|"$/g, "")); } catch { return utf8[1].trim(); }
  }
  return /filename\s*=\s*"([^"]+)"/i.exec(header)?.[1] ?? /filename\s*=\s*([^;\s]+)/i.exec(header)?.[1] ?? null;
}

/** Fetches a binary file (e.g. an invoice PDF) from `/api/v1` and normalizes failures to `ApiError`. */
export async function apiFetchBinary(
  path: string,
  request: BinaryApiRequest = {}
): Promise<BinaryApiResponse> {
  const { query, accept = "application/octet-stream", headers, signal } = request;
  try {
    await ensureMockReady();
  } catch (cause) {
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.mockUnavailable,
      message: "The mock API could not start. Reload the page to try again.",
      cause,
    });
  }
  let response: Response;
  try {
    response = await fetch(buildUrl(path, query, getApiBaseUrl()), {
      method: "GET",
      credentials: "include",
      signal,
      headers: { Accept: accept, ...(headers ?? {}) },
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.network,
      message: "Could not reach the server. Check your connection and try again.",
      cause,
    });
  }
  if (!response.ok) {
    let payload: unknown;
    try { payload = await readJson(response); } catch { payload = undefined; }
    const error = parseErrorPayload(response.status, payload, false);
    if (response.status === 401) notifyUnauthorized(error, path);
    else if (response.status === 403) notifyForbidden(error, path);
    throw error;
  }
  return {
    blob: await response.blob(),
    filename: parseContentDispositionFilename(response.headers.get("Content-Disposition")),
    contentType: response.headers.get("Content-Type"),
  };
}

/**
 * Calls Qrew's same-origin Better Auth endpoints under `/api/auth/*` (proxied via
 * `QREW_BACKEND_ORIGIN` in `http` mode, answered by MSW in `mock` mode).
 */
export function authFetch<TSchema extends z.ZodType | null>(
  path: string,
  request: ApiRequest<TSchema>
): Promise<ApiResult<TSchema>> {
  return performFetch(getAuthBaseUrl(), path, request, true);
}

/** The URL comes from an API response: accept https, or http only for a local or test host. */
function assertSafeUploadUrl(uploadUrl: string): void {
  let url: URL | null = null;
  try {
    url = new URL(uploadUrl);
  } catch {
    url = null;
  }
  const local =
    url !== null &&
    (url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".test"));
  if (url === null || !(url.protocol === "https:" || (url.protocol === "http:" && local))) {
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: "The upload address is not valid.",
    });
  }
}

/**
 * Uploads binary bytes directly to a presigned URL (keeps all `fetch` calls inside client.ts).
 * The one narrow cross-origin exception: only `Content-Type` is sent and credentials are
 * omitted, so cookies and auth headers never reach the storage host.
 */
export async function apiUploadPresigned(
  uploadUrl: string,
  body: Blob | ArrayBuffer,
  headers: Record<string, string> = {}
): Promise<void> {
  await ensureMockReady();
  assertSafeUploadUrl(uploadUrl);

  const contentType = Object.entries(headers).find(([name]) => name.toLowerCase() === "content-type");

  let response: Response;
  try {
    response = await fetch(uploadUrl, {
      method: "PUT",
      headers: contentType ? { "Content-Type": contentType[1] } : {},
      credentials: "omit",
      body,
    });
  } catch (cause) {
    throw new ApiError({
      status: 0,
      code: CLIENT_ERROR_CODES.network,
      message: "Could not reach the upload URL. Check your connection and try again.",
      cause,
    });
  }

  if (!response.ok) {
    let payload: unknown = null;
    try {
      payload = await readJson(response);
    } catch {
      payload = null;
    }
    const envelope = ApiErrorSchema.safeParse(payload);
    if (envelope.success) {
      const { code, message, details, requestId } = envelope.data.error;
      throw new ApiError({ status: response.status, code, message, details, requestId });
    }
    throw new ApiError({
      status: response.status,
      code: CLIENT_ERROR_CODES.invalidResponse,
      message: `Image upload failed with status ${response.status}.`,
    });
  }
}
