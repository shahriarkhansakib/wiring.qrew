/**
 * Server-side lookup of a client address, for `src/proxy.ts`. Answers are kept in memory for a
 * short time (best effort: each server instance has its own). MSW never runs here, so there is no
 * mock for this endpoint.
 */
import { HostnameSchema, PublicHostDtoSchema, type PublicHostDto } from "@/contracts/qrew1/client-domains";
import { serverApiFetch } from "../client";
import { isApiError } from "../errors";

export type PublicHostLookup =
  | { readonly kind: "active"; readonly host: PublicHostDto }
  | { readonly kind: "not-set-up" }
  | { readonly kind: "unavailable" };

/** Qrew caches an answer for 60 s; a new address should be picked up sooner than that. */
export const ACTIVE_TTL_MS = 60_000;
export const NOT_SET_UP_TTL_MS = 10_000;
/** How long an active address stays up while lookups fail, and how often they are retried. */
export const STALE_MAX_MS = 60 * 60_000;
export const RETRY_TTL_MS = 10_000;
const TIMEOUT_MS = 8_000;
const MAX_ENTRIES = 500;

interface Entry {
  expiresAt: number;
  result: Promise<PublicHostLookup>;
  /** The last active answer and when Qrew gave it. */
  lastActive?: { readonly answer: PublicHostLookup; readonly at: number };
}

const cache = new Map<string, Entry>();

export function clearPublicHostCache(): void {
  cache.clear();
}

function apiBaseUrl(): string | null {
  const origin = process.env.QREW_BACKEND_ORIGIN?.trim();
  if (origin) return `${origin.replace(/\/+$/, "")}/api/v1`;
  const base = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  return base && /^https?:\/\//.test(base) ? base.replace(/\/+$/, "") : null;
}

async function request(hostname: string): Promise<PublicHostLookup> {
  const baseUrl = apiBaseUrl();
  if (!baseUrl) return { kind: "unavailable" };
  try {
    const host = await serverApiFetch(baseUrl, `/public/hosts/${encodeURIComponent(hostname)}`, {
      schema: PublicHostDtoSchema,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { kind: "active", host };
  } catch (error) {
    // Only Qrew's own "not found": a 404 from a wrong origin is a fault, not a missing address.
    return isApiError(error) && error.status === 404 && error.code === "NOT_FOUND"
      ? { kind: "not-set-up" }
      : { kind: "unavailable" };
  }
}

/** Sets how long an answer is kept, and which answer a failed lookup gives. */
function settle(hostname: string, entry: Entry, result: PublicHostLookup): PublicHostLookup {
  const now = Date.now();
  if (result.kind === "active") {
    entry.lastActive = { answer: result, at: now };
  } else if (result.kind === "not-set-up") {
    // A removed address stops working at once, even if lookups fail right after.
    entry.lastActive = undefined;
    entry.expiresAt = now + NOT_SET_UP_TTL_MS;
  } else if (entry.lastActive && now - entry.lastActive.at < STALE_MAX_MS) {
    entry.expiresAt = now + RETRY_TTL_MS;
    return entry.lastActive.answer;
  } else {
    cache.delete(hostname);
  }
  return result;
}

export function lookupPublicHost(rawHostname: string): Promise<PublicHostLookup> {
  const parsed = HostnameSchema.safeParse(rawHostname);
  // Qrew answers 404 for these, so they are not worth a call.
  if (!parsed.success) return Promise.resolve({ kind: "not-set-up" });
  const hostname = parsed.data;

  const cached = cache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  if (cache.size >= MAX_ENTRIES) cache.clear();
  const entry: Entry = {
    expiresAt: Date.now() + ACTIVE_TTL_MS,
    result: request(hostname),
    lastActive: cached?.lastActive,
  };
  cache.set(hostname, entry);
  entry.result = entry.result.then((result) => settle(hostname, entry, result));
  return entry.result;
}
