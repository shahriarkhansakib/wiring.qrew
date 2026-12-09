import type { ApiErrorResponse } from "@/contracts";

export type ApiErrorDetail = NonNullable<ApiErrorResponse["error"]["details"]>[number];

/**
 * Client-side error codes, used when the server never produced an envelope.
 * Server codes (FORBIDDEN, NOT_FOUND, VALIDATION_ERROR, ...) pass through unchanged.
 */
export const CLIENT_ERROR_CODES = {
  network: "NETWORK_ERROR",
  invalidResponse: "INVALID_RESPONSE",
  mockUnavailable: "MOCK_UNAVAILABLE",
} as const;

/**
 * The one error type every API call rejects with. It carries qrew1's error envelope
 * (`{ error: { code, message, details?, requestId } }`) plus the HTTP status.
 * `status` is 0 when no HTTP response was received or the response was unusable.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: ApiErrorDetail[];
  readonly requestId: string | null;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string | null;
    cause?: unknown;
  }) {
    super(params.message, params.cause !== undefined ? { cause: params.cause } : undefined);
    this.name = "ApiError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details ?? [];
    this.requestId = params.requestId ?? null;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}
