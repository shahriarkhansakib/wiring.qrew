import {
  PlatformLandingDtoSchema,
  TenantLandingDtoSchema,
  type PlatformLandingDto,
  type TenantLandingDto,
} from "@/contracts";
import { apiFetch } from "../client";

export function getPlatformLanding(): Promise<PlatformLandingDto> {
  return apiFetch("/api/v1/landing/platform", {
    schema: PlatformLandingDtoSchema,
  });
}

export function getTenantLanding(tenantSlug: string): Promise<TenantLandingDto> {
  return apiFetch(`/api/v1/landing/tenants/${encodeURIComponent(tenantSlug)}`, {
    schema: TenantLandingDtoSchema,
  });
}

export const landingApi = {
  getPlatformLanding,
  getTenantLanding,
};
