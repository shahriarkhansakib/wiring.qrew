import {
  OfficeClientDtoSchema,
  OfficeStaffDtoSchema,
  PaginatedOfficeClientsResponseSchema,
  PaginatedOfficeStaffsResponseSchema,
  type ArchiveOfficeClientRequest,
  type CreateOfficeClientRequest,
  type ListOfficeClientsQuery,
  type ListOfficeStaffsQuery,
  type OfficeClientDto,
  type OfficeStaffDto,
  type PaginatedOfficeClientsResponse,
  type PaginatedOfficeStaffsResponse,
  type UpdateOfficeClientRequest,
  type UpdateOfficeStaffRequest,
} from "@/contracts";
import { apiFetch } from "../client";

function officeBase(officeId: string): string {
  return `/offices/${encodeURIComponent(officeId)}`;
}

/** Office Clients & Staffs API endpoints (Issue #43). */
export const officeRecordsApi = {
  clients: {
    /** GET /api/v1/offices/{officeId}/clients */
    list(
      officeId: string,
      query: Partial<ListOfficeClientsQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeClientsResponse> {
      return apiFetch(`${officeBase(officeId)}/clients`, {
        query: { ...query },
        schema: PaginatedOfficeClientsResponseSchema,
        signal,
      });
    },

    /** POST /api/v1/offices/{officeId}/clients -> 201 */
    create(officeId: string, body: CreateOfficeClientRequest): Promise<OfficeClientDto> {
      return apiFetch(`${officeBase(officeId)}/clients`, {
        method: "POST",
        body,
        schema: OfficeClientDtoSchema,
      });
    },

    /** PATCH /api/v1/offices/{officeId}/clients/{clientId} */
    update(
      officeId: string,
      clientId: string,
      body: UpdateOfficeClientRequest
    ): Promise<OfficeClientDto> {
      return apiFetch(`${officeBase(officeId)}/clients/${encodeURIComponent(clientId)}`, {
        method: "PATCH",
        body,
        schema: OfficeClientDtoSchema,
      });
    },

    /** POST /api/v1/offices/{officeId}/clients/{clientId}/archive */
    archive(
      officeId: string,
      clientId: string,
      body: ArchiveOfficeClientRequest
    ): Promise<OfficeClientDto> {
      return apiFetch(`${officeBase(officeId)}/clients/${encodeURIComponent(clientId)}/archive`, {
        method: "POST",
        body,
        schema: OfficeClientDtoSchema,
      });
    },
  },

  staffs: {
    /** GET /api/v1/offices/{officeId}/staffs */
    list(
      officeId: string,
      query: Partial<ListOfficeStaffsQuery> = {},
      signal?: AbortSignal
    ): Promise<PaginatedOfficeStaffsResponse> {
      return apiFetch(`${officeBase(officeId)}/staffs`, {
        query: { ...query },
        schema: PaginatedOfficeStaffsResponseSchema,
        signal,
      });
    },

    /** PATCH /api/v1/offices/{officeId}/staffs/{staffId} */
    update(
      officeId: string,
      staffId: string,
      body: UpdateOfficeStaffRequest
    ): Promise<OfficeStaffDto> {
      return apiFetch(`${officeBase(officeId)}/staffs/${encodeURIComponent(staffId)}`, {
        method: "PATCH",
        body,
        schema: OfficeStaffDtoSchema,
      });
    },
  },
};
