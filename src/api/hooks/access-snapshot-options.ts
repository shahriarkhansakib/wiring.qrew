import type { AccessSnapshotDto } from "@/contracts";
import { CLIENT_ERROR_CODES, isApiError } from "../errors";

export const ACCESS_SNAPSHOT_REFRESH_LEAD_MS = 30_000;
export const ACCESS_SNAPSHOT_MIN_REFRESH_MS = 30_000;
export const ACCESS_SNAPSHOT_MAX_REFRESH_MS = 60 * 60 * 1000;
export const ACCESS_SNAPSHOT_MAX_RETRIES = 2;

/**
 * Schedules background refresh 30s before `snapshot.expiresAt` (clamped to `[30s, 1h]`).
 * Stops polling (`false`) on 4xx responses such as 401/403.
 */
export function computeAccessSnapshotRefetchInterval(
  snapshot: AccessSnapshotDto | undefined,
  error?: unknown,
  nowMs: number = Date.now()
): number | false {
  if (!snapshot) return false;
  if (isApiError(error) && error.status >= 400 && error.status < 500) {
    return false;
  }
  const expiresMs = Date.parse(snapshot.expiresAt);
  if (Number.isNaN(expiresMs)) {
    return ACCESS_SNAPSHOT_MIN_REFRESH_MS;
  }
  const target = expiresMs - nowMs - ACCESS_SNAPSHOT_REFRESH_LEAD_MS;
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
    state: { data: AccessSnapshotDto | undefined; error: unknown };
  }) => computeAccessSnapshotRefetchInterval(query.state.data, query.state.error),
  retry: shouldRetryAccessSnapshot,
} as const;
