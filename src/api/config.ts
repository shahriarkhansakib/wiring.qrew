/**
 * Which backend answers `/api/v1`:
 * - `mock` (default, Vercel previews included): MSW in the browser, backed by DataStore.
 * - `http`: a real qrew1 API at NEXT_PUBLIC_API_BASE_URL.
 *
 * NEXT_PUBLIC_* values are inlined at build time.
 */
export type ApiMode = "mock" | "http";

export const API_MODE: ApiMode = process.env.NEXT_PUBLIC_API_MODE === "http" ? "http" : "mock";

export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

const DEFAULT_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || `${BASE_PATH}/api/v1`;

let apiBaseUrl = DEFAULT_API_BASE_URL;

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

/** Tests only: Node's fetch needs an absolute URL (for example `http://localhost/api/v1`). */
export function setApiBaseUrl(url: string | null): void {
  apiBaseUrl = url ?? DEFAULT_API_BASE_URL;
}
