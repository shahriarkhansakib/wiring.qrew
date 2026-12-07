import { HttpResponse } from "msw";
import type { z } from "zod";
import type { ApiErrorResponse } from "@/contracts";

type ErrorDetail = NonNullable<ApiErrorResponse["error"]["details"]>[number];

/** Default error code per status, matching qrew1's `apps/api/src/shared/errors.ts`. */
export const DEFAULT_ERROR_CODES: Record<number, string> = {
  400: "VALIDATION_ERROR",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  422: "VALIDATION_ERROR",
  500: "INTERNAL_ERROR",
  503: "SERVICE_UNAVAILABLE",
};

const DEFAULT_ERROR_MESSAGES: Record<number, string> = {
  400: "Request validation failed",
  401: "Authentication is required",
  403: "You do not have permission to perform this action",
  404: "Requested resource was not found",
  409: "Resource conflict",
  422: "Request validation failed",
  500: "An internal error occurred",
  503: "The service is temporarily unavailable",
};

function newRequestId(): string {
  return `req_${crypto.randomUUID()}`;
}

/** The qrew1 error envelope. Every non-2xx mock response is built here. */
export function errorResponse(
  status: number,
  code: string = DEFAULT_ERROR_CODES[status] ?? "ERROR",
  message: string = DEFAULT_ERROR_MESSAGES[status] ?? "Request failed",
  details?: ErrorDetail[]
) {
  const body: ApiErrorResponse = {
    error: {
      code,
      message,
      ...(details && details.length > 0 ? { details } : {}),
      requestId: newRequestId(),
    },
  };
  return HttpResponse.json(body, { status });
}

/** 422 VALIDATION_ERROR (as qrew1 answers a ZodError) with one `details[]` entry per Zod issue (`field` = dotted path). */
export function validationErrorResponse(error: z.ZodError, message = "Request validation failed") {
  return errorResponse(
    422,
    "VALIDATION_ERROR",
    message,
    error.issues.map((issue) => ({
      field: issue.path.join(".") || undefined,
      message: issue.message,
      code: issue.code,
    }))
  );
}
