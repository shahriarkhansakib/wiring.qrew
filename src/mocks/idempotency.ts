import { HttpResponse } from "msw";
import { IdempotencyKeySchema } from "@/contracts";
import { errorResponse } from "./http";

export interface MockIdempotencyEntry {
  readonly key: string;
  readonly requestHash: string;
  readonly responseStatus: number;
  readonly responseBody: unknown;
  readonly createdAt: string;
}

const ENTRIES_BY_STATE = new WeakMap<object, Map<string, MockIdempotencyEntry>>();

function getEntryMap(state: object): Map<string, MockIdempotencyEntry> {
  let map = ENTRIES_BY_STATE.get(state);
  if (!map) {
    map = new Map();
    ENTRIES_BY_STATE.set(state, map);
  }
  return map;
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) {
        sorted[key] = canonicalize(v);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Parses an optional `Idempotency-Key` header.
 * Returns `{ key: null }` when absent, `{ key }` when valid, or `{ response }` (422) when invalid.
 */
export function parseOptionalIdempotencyKey(
  request: Request
): { readonly key: string | null } | { readonly response: Response } {
  const rawKey = request.headers.get("Idempotency-Key");
  if (rawKey === null) {
    return { key: null };
  }
  const parsed = IdempotencyKeySchema.safeParse(rawKey);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid Idempotency-Key header";
    return {
      response: errorResponse(422, "VALIDATION_ERROR", message, [
        { field: "Idempotency-Key", message },
      ]),
    };
  }
  return { key: parsed.data };
}

export function buildIdempotencyHash(routeKey: string, payload: unknown): string {
  return JSON.stringify({ routeKey, payload: canonicalize(payload) });
}

/**
 * Checks for an existing idempotent response for `(state, key)`.
 * Returns a replay `Response` or `409 IDEMPOTENCY_KEY_REUSED` if the key was already used;
 * otherwise returns `null` so the handler can proceed.
 */
export function matchIdempotencyEntry(
  state: object,
  key: string | null,
  requestHash: string
): Response | null {
  if (!key) return null;
  const existing = getEntryMap(state).get(key);
  if (!existing) return null;
  if (existing.requestHash !== requestHash) {
    return errorResponse(
      409,
      "IDEMPOTENCY_KEY_REUSED",
      "This Idempotency-Key was already used for a different request"
    );
  }
  return HttpResponse.json(existing.responseBody as never, { status: existing.responseStatus });
}

export function recordIdempotencyEntry(
  state: object,
  key: string | null,
  requestHash: string,
  responseStatus: number,
  responseBody: unknown,
  createdAt: string
): void {
  if (!key) return;
  getEntryMap(state).set(key, {
    key,
    requestHash,
    responseStatus,
    responseBody,
    createdAt,
  });
}
