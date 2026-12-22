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
const TIMEOUT_MS = 8_000;
const MAX_ENTRIES = 500;

interface Entry {
  expiresAt: number;
  result: Promise<PublicHostLookup>;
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

export function lookupPublicHost(rawHostname: string): Promise<PublicHostLookup> {
  const parsed = HostnameSchema.safeParse(rawHostname);
  // Qrew answers 404 for these, so they are not worth a call.
  if (!parsed.success) return Promise.resolve({ kind: "not-set-up" });
  const hostname = parsed.data;

  const cached = cache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  if (cache.size >= MAX_ENTRIES) cache.clear();
  const entry: Entry = { expiresAt: Date.now() + ACTIVE_TTL_MS, result: request(hostname) };
  cache.set(hostname, entry);
  entry.result = entry.result.then((result) => {
    if (result.kind === "not-set-up") entry.expiresAt = Date.now() + NOT_SET_UP_TTL_MS;
    if (result.kind === "unavailable") cache.delete(hostname);
    return result;
  });
  return entry.result;
}
