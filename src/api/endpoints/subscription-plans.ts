import {
  SubscriptionPlanDtoSchema,
  SubscriptionPlanListResponseSchema,
  SubscriptionPlanTenantListResponseSchema,
  type CreateSubscriptionPlanRequest,
  type SubscriptionPlanDto,
  type SubscriptionPlanListQuery,
  type SubscriptionPlanListResponse,
  type SubscriptionPlanTenantListResponse,
  type UpdateSubscriptionPlanRequest,
} from "@/contracts";
import { apiFetch } from "../client";

const BASE = "/platform/subscription-plans";

function planPath(planId: string): string {
  return `${BASE}/${encodeURIComponent(planId)}`;
}

/**
 * Platform → subscription plans (proposed contract). Permission: `platform:plans:read` for
 * reads, `platform:plans:manage` for writes.
 */
export const subscriptionPlansApi = {
  /** GET /api/v1/platform/subscription-plans?page&pageSize */
  list(query: SubscriptionPlanListQuery = {}, signal?: AbortSignal): Promise<SubscriptionPlanListResponse> {
    return apiFetch(BASE, { query: { ...query }, schema: SubscriptionPlanListResponseSchema, signal });
  },

  /** GET /api/v1/platform/subscription-plans/{planId} */
  get(planId: string, signal?: AbortSignal): Promise<SubscriptionPlanDto> {
    return apiFetch(planPath(planId), { schema: SubscriptionPlanDtoSchema, signal });
  },

  /** GET /api/v1/platform/subscription-plans/{planId}/tenants?page&pageSize */
  listTenants(
    planId: string,
    query: SubscriptionPlanListQuery = {},
    signal?: AbortSignal
  ): Promise<SubscriptionPlanTenantListResponse> {
    return apiFetch(`${planPath(planId)}/tenants`, {
      query: { ...query },
      schema: SubscriptionPlanTenantListResponseSchema,
      signal,
    });
  },

  /** POST /api/v1/platform/subscription-plans → 201 */
  create(body: CreateSubscriptionPlanRequest): Promise<SubscriptionPlanDto> {
    return apiFetch(BASE, { method: "POST", body, schema: SubscriptionPlanDtoSchema });
  },

  /** PATCH /api/v1/platform/subscription-plans/{planId} */
  update(planId: string, body: UpdateSubscriptionPlanRequest): Promise<SubscriptionPlanDto> {
    return apiFetch(planPath(planId), { method: "PATCH", body, schema: SubscriptionPlanDtoSchema });
  },

  /** DELETE /api/v1/platform/subscription-plans/{planId}?reassignTo → 204 */
  remove(planId: string, options: { reassignTo?: string } = {}): Promise<void> {
    return apiFetch(planPath(planId), {
      method: "DELETE",
      query: { reassignTo: options.reassignTo },
      schema: null,
    });
  },

  /** POST /api/v1/platform/subscription-plans/reset */
  reset(): Promise<SubscriptionPlanListResponse> {
    return apiFetch(`${BASE}/reset`, { method: "POST", schema: SubscriptionPlanListResponseSchema });
  },
};
