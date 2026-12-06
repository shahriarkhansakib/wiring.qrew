import { QueryClient } from "@tanstack/react-query";
import { CLIENT_ERROR_CODES, isApiError } from "./errors";

const MAX_NETWORK_RETRIES = 1;

/**
 * Retry only when no response arrived (network error). An HTTP error is the server's
 * answer: retrying a 4xx never helps, and a 5xx is shown with a Retry button instead,
 * which keeps `?mock_error=500` visible on the first try.
 */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return (
    isApiError(error) &&
    error.code === CLIENT_ERROR_CODES.network &&
    failureCount < MAX_NETWORK_RETRIES
  );
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetry,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}
