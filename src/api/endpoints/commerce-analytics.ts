import {
  CommerceAnalyticsDtoSchema,
  type CommerceAnalyticsDto,
  type CommerceAnalyticsQuery,
} from "@/contracts";
import { apiFetch } from "../client";

function enc(id: string): string {
  return encodeURIComponent(id);
}

export const commerceAnalyticsApi = {
  getAnalytics(
    tenantId: string,
    officeId: string,
    query: Partial<CommerceAnalyticsQuery> = {},
    signal?: AbortSignal
  ): Promise<CommerceAnalyticsDto> {
    return apiFetch(`/tenants/${enc(tenantId)}/offices/${enc(officeId)}/commerce/analytics`, {
      query,
      signal,
      schema: CommerceAnalyticsDtoSchema,
    });
  },
};
