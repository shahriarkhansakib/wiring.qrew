import {
  TenantMemberDtoSchema,
  TenantMembersDirectoryDtoSchema,
  TenantOfficeDtoSchema,
  TenantOfficeListResponseSchema,
  TenantOverviewDtoSchema,
  type AddTenantMemberRequest,
  type CreateTenantOfficeRequest,
  type TenantMemberDto,
  type TenantMembersDirectoryDto,
  type TenantOfficeDto,
  type TenantOfficeListResponse,
  type TenantOverviewDto,
  type UpdateTenantMemberRequest,
  type UpdateTenantOfficeRequest,
} from "@/contracts";
import { apiFetch } from "../client";

export const tenantWorkspaceApi = {
  getOverview(tenantId: string, signal?: AbortSignal): Promise<TenantOverviewDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/overview`, {
      schema: TenantOverviewDtoSchema,
      signal,
    });
  },

  listOffices(tenantId: string, signal?: AbortSignal): Promise<TenantOfficeListResponse> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/offices`, {
      schema: TenantOfficeListResponseSchema,
      signal,
    });
  },

  createOffice(tenantId: string, body: CreateTenantOfficeRequest): Promise<TenantOfficeDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/offices`, {
      method: "POST",
      body,
      schema: TenantOfficeDtoSchema,
    });
  },

  updateOffice(
    tenantId: string,
    officeId: string,
    body: UpdateTenantOfficeRequest
  ): Promise<TenantOfficeDto> {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`,
      {
        method: "PATCH",
        body,
        schema: TenantOfficeDtoSchema,
      }
    );
  },

  deleteOffice(tenantId: string, officeId: string): Promise<void> {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },

  listMembers(tenantId: string, signal?: AbortSignal): Promise<TenantMembersDirectoryDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/members`, {
      schema: TenantMembersDirectoryDtoSchema,
      signal,
    });
  },

  addMember(tenantId: string, body: AddTenantMemberRequest): Promise<TenantMemberDto> {
    return apiFetch(`/tenants/${encodeURIComponent(tenantId)}/members`, {
      method: "POST",
      body,
      schema: TenantMemberDtoSchema,
    });
  },

  updateMemberRole(
    tenantId: string,
    userId: string,
    body: UpdateTenantMemberRequest
  ): Promise<TenantMemberDto> {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        body,
        schema: TenantMemberDtoSchema,
      }
    );
  },

  removeMember(tenantId: string, userId: string): Promise<void> {
    return apiFetch(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`,
      {
        method: "DELETE",
        schema: null,
      }
    );
  },
};
