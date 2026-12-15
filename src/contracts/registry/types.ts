import type { z } from "zod";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export type ContractSource = "qrew1" | "proposed";

export type SuccessStatusCode = 200 | 201 | 204;

export type ErrorStatusCode = 400 | 401 | 403 | 404 | 409 | 422 | 500 | 503;

export interface EndpointResponseDef {
  status: SuccessStatusCode;
  schema: z.ZodType | null;
  contentType?: string;
  description?: string;
}

export interface EndpointErrorDef {
  status: ErrorStatusCode;
  codes?: readonly string[];
  description?: string;
}

export interface EndpointDefinition {
  method: HttpMethod;
  path: `/api/v1/${string}`;
  operationId: string;
  domain: string;
  source: ContractSource;
  summary: string;
  description?: string;
  permission: string;
  params?: z.ZodObject<z.ZodRawShape>;
  query?: z.ZodObject<z.ZodRawShape>;
  body?: z.ZodType;
  bodyContentType?: string;
  response: EndpointResponseDef;
  errors: readonly EndpointErrorDef[];
}

export function err(
  status: ErrorStatusCode,
  codes?: readonly string[],
  description?: string,
): EndpointErrorDef {
  return { status, codes, description };
}
