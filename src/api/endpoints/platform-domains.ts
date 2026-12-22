import {
  PlatformEmailSenderDtoSchema,
  PlatformTenantDomainDtoSchema,
  PlatformTenantDomainsResponseSchema,
  TenantBrandDtoSchema,
  type AddPlatformEmailSenderRequest,
  type AddPlatformTenantDomainRequest,
  type PlatformEmailSenderDto,
  type PlatformTenantDomainDto,
  type PlatformTenantDomainsResponse,
  type TenantBrandDto,
  type TenantBrandUpdate,
} from "@/contracts";
import { apiFetch } from "../client";

function domainsBase(tenantId: string): string {
  return `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/domains`;
}

export function getPlatformTenantDomains(
  tenantId: string
): Promise<PlatformTenantDomainsResponse> {
  return apiFetch(domainsBase(tenantId), {
    schema: PlatformTenantDomainsResponseSchema,
  });
}

export function addPlatformTenantDomain(
  tenantId: string,
  body: AddPlatformTenantDomainRequest
): Promise<PlatformTenantDomainDto> {
  return apiFetch(domainsBase(tenantId), {
    method: "POST",
    body,
    schema: PlatformTenantDomainDtoSchema,
  });
}

export function checkPlatformTenantDomain(
  tenantId: string,
  domainId: string
): Promise<PlatformTenantDomainDto> {
  return apiFetch(`${domainsBase(tenantId)}/${encodeURIComponent(domainId)}/check`, {
    method: "POST",
    schema: PlatformTenantDomainDtoSchema,
  });
}

export function setPrimaryPlatformTenantDomain(
  tenantId: string,
  domainId: string
): Promise<PlatformTenantDomainDto> {
  return apiFetch(`${domainsBase(tenantId)}/${encodeURIComponent(domainId)}/primary`, {
    method: "POST",
    schema: PlatformTenantDomainDtoSchema,
  });
}

export function removePlatformTenantDomain(
  tenantId: string,
  domainId: string
): Promise<PlatformTenantDomainDto> {
  return apiFetch(`${domainsBase(tenantId)}/${encodeURIComponent(domainId)}`, {
    method: "DELETE",
    schema: PlatformTenantDomainDtoSchema,
  });
}

export function getPlatformTenantBrand(tenantId: string): Promise<TenantBrandDto> {
  return apiFetch(`/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/brand`, {
    schema: TenantBrandDtoSchema,
  });
}

export function updatePlatformTenantBrand(
  tenantId: string,
  body: TenantBrandUpdate
): Promise<TenantBrandDto> {
  return apiFetch(`/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/brand`, {
    method: "PATCH",
    body,
    schema: TenantBrandDtoSchema,
  });
}

export function configurePlatformEmailSender(
  tenantId: string,
  body: AddPlatformEmailSenderRequest
): Promise<PlatformEmailSenderDto> {
  return apiFetch(`${domainsBase(tenantId)}/email-sender`, {
    method: "POST",
    body,
    schema: PlatformEmailSenderDtoSchema,
  });
}

export function checkPlatformEmailSender(tenantId: string): Promise<PlatformEmailSenderDto> {
  return apiFetch(`${domainsBase(tenantId)}/email-sender/check`, {
    method: "POST",
    schema: PlatformEmailSenderDtoSchema,
  });
}

export const platformDomainsApi = {
  getPlatformTenantDomains,
  addPlatformTenantDomain,
  checkPlatformTenantDomain,
  setPrimaryPlatformTenantDomain,
  removePlatformTenantDomain,
  getPlatformTenantBrand,
  updatePlatformTenantBrand,
  configurePlatformEmailSender,
  checkPlatformEmailSender,
};
