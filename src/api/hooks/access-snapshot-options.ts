import type { AccessSnapshotDto } from "@/contracts";
import { getAccessSnapshotTtlMs } from "@/lib/access";
import { CLIENT_ERROR_CODES, isApiError } from "../errors";

export const ACCESS_SNAPSHOT_REFRESH_LEAD_MS = 30_000;
export const ACCESS_SNAPSHOT_MIN_REFRESH_MS = 30_000;
export const ACCESS_SNAPSHOT_MAX_REFRESH_MS = 60 * 60 * 1000;
export const ACCESS_SNAPSHOT_MAX_RETRIES = 2;

/**
 * Schedules background refresh 30s before the server-issued lifetime (`expiresAt - issuedAt`)
 * elapses from `dataUpdatedAt` (clamped to `[30s, 1h]`), avoiding client-vs-server clock skew.
 * Stops polling (`false`) on 4xx responses such as 401/403.
 */
export function computeAccessSnapshotRefetchInterval(
  snapshot: AccessSnapshotDto | undefined,
  error?: unknown,
  dataUpdatedAt: number = 0,
  nowMs?: number
): number | false {
  if (!snapshot) return false;
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return false;
  }
  const ttlMs = getAccessSnapshotTtlMs(snapshot);
  if (ttlMs === null) {
    return ACCESS_SNAPSHOT_MIN_REFRESH_MS;
  }
  if (nowMs === undefined && typeof window === "undefined") {
    return false;
  }
  const resolvedNowMs = nowMs ?? Date.now();
  const remainingMs = dataUpdatedAt > 0 ? dataUpdatedAt + ttlMs - resolvedNowMs : ttlMs;
  const target = remainingMs - ACCESS_SNAPSHOT_REFRESH_LEAD_MS;
  return Math.min(
    ACCESS_SNAPSHOT_MAX_REFRESH_MS,
    Math.max(ACCESS_SNAPSHOT_MIN_REFRESH_MS, target)
  );
}

/**
 * Retries transient network and 5xx errors on access snapshot queries up to 2 times;
 * never retries 4xx (including 401/403).
 */
export function shouldRetryAccessSnapshot(failureCount: number, error: unknown): boolean {
  if (failureCount >= ACCESS_SNAPSHOT_MAX_RETRIES) return false;
  if (!isApiError(error)) return false;
  return error.code === CLIENT_ERROR_CODES.network || error.status >= 500;
}

export const ACCESS_SNAPSHOT_QUERY_OPTIONS = {
  refetchOnWindowFocus: true,
  refetchInterval: (query: {
    state: { data: AccessSnapshotDto | undefined; error: unknown; dataUpdatedAt: number };
  }) =>
    computeAccessSnapshotRefetchInterval(
      query.state.data,
      query.state.error,
      query.state.dataUpdatedAt
    ),
  retry: shouldRetryAccessSnapshot,
} as const;
