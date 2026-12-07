"use client";

import { useCallback } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import type {
  CreateSubscriptionPlanRequest,
  SubscriptionPlanListQuery,
  SubscriptionPlanTenantListResponse,
  UpdateSubscriptionPlanRequest,
} from "@/contracts";
import { api } from "../endpoints";
import { queryKeys } from "../query-keys";

/** One page of subscription plans. */
export function useSubscriptionPlans(query: SubscriptionPlanListQuery = {}) {
  return useQuery({
    queryKey: queryKeys.platform.subscriptionPlans.list(query),
    queryFn: ({ signal }) => api.platform.subscriptionPlans.list(query, signal),
  });
}

/** The tenants request of one plan. */
export interface PlanTenantsState {
  data: SubscriptionPlanTenantListResponse | undefined;
  error: Error | null;
  isPending: boolean;
  isFetching: boolean;
  refetch: () => void;
}

export type PlanTenantsResult = Record<string, PlanTenantsState>;

/**
 * The tenants on each of several plans, one request per plan (the endpoint is per plan), so
 * each plan has its own loading, error and Retry.
 */
export function usePlanTenants(
  planIds: readonly string[],
  query: SubscriptionPlanListQuery = {}
): PlanTenantsResult {
  const combine = useCallback(
    (results: UseQueryResult<SubscriptionPlanTenantListResponse>[]) => {
      const byPlan: PlanTenantsResult = {};
      results.forEach((result, index) => {
        byPlan[planIds[index]] = {
          data: result.data,
          error: result.error ?? null,
          isPending: result.isPending,
          isFetching: result.isFetching,
          refetch: () => void result.refetch(),
        };
      });
      return byPlan;
    },
    [planIds]
  );

  return useQueries({
    queries: planIds.map((planId) => ({
      queryKey: queryKeys.platform.subscriptionPlans.tenants(planId, query),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        api.platform.subscriptionPlans.listTenants(planId, query, signal),
    })),
    combine,
  });
}

/**
 * Plan writes can change `tenant.plan` (rename, delete with reassign, reset), so every plan
 * mutation refreshes the plans and the tenants queries.
 */
function useInvalidatePlansAndTenants() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.platform.subscriptionPlans.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.platform.tenants.all }),
      ]),
    [queryClient]
  );
}

export function useCreatePlan() {
  const invalidate = useInvalidatePlansAndTenants();
  return useMutation({
    mutationFn: (body: CreateSubscriptionPlanRequest) => api.platform.subscriptionPlans.create(body),
    onSettled: invalidate,
  });
}

export function useUpdatePlan() {
  const invalidate = useInvalidatePlansAndTenants();
  return useMutation({
    mutationFn: ({ planId, body }: { planId: string; body: UpdateSubscriptionPlanRequest }) =>
      api.platform.subscriptionPlans.update(planId, body),
    onSettled: invalidate,
  });
}

export function useDeletePlan() {
  const invalidate = useInvalidatePlansAndTenants();
  return useMutation({
    mutationFn: ({ planId, reassignTo }: { planId: string; reassignTo?: string }) =>
      api.platform.subscriptionPlans.remove(planId, { reassignTo }),
    onSettled: invalidate,
  });
}

export function useResetPlans() {
  const invalidate = useInvalidatePlansAndTenants();
  return useMutation({
    mutationFn: () => api.platform.subscriptionPlans.reset(),
    onSettled: invalidate,
  });
}
