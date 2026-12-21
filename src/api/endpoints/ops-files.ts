import {
  FileDtoSchema,
  FileListDtoSchema,
  FileStageDtoSchema,
  FileStageHistoryListDtoSchema,
  FileStageRequiredFieldDtoSchema,
  FileStageTransitionDtoSchema,
  FileWorkflowDtoSchema,
  PaymentListDtoSchema,
  type CreateFileRequest,
  type CreateFileStageRequest,
  type FileDto,
  type FileListDto,
  type FileStageDto,
  type FileStageHistoryListDto,
  type FileStageRequiredFieldDto,
  type FileStageTransitionDto,
  type FileWorkflowDto,
  type ListFilesQuery,
  type ListPaymentsQuery,
  type MoveFileStageRequest,
  type PaymentListDto,
  type ReorderFileStagesRequest,
  type ReplaceFileStageTransitionsRequest,
  type SetStageRequiredFieldsRequest,
  type UpdateFileRequest,
  type UpdateFileStageRequest,
} from "@/contracts";
import {
  ExpenseListDtoSchema,
  RequisitionListDtoSchema,
  type ExpenseListDto,
  type ListExpensesQuery,
  type ListRequisitionsQuery,
  type RequisitionListDto,
} from "@/contracts/qrew1/wallets";
import { apiFetch } from "../client";

function officeBase(tenantId: string, officeId: string): string {
  return `/tenants/${encodeURIComponent(tenantId)}/offices/${encodeURIComponent(officeId)}`;
}

function filesBase(tenantId: string, officeId: string): string {
  return `${officeBase(tenantId, officeId)}/files`;
}

function filePath(tenantId: string, officeId: string, fileId: string): string {
  return `${filesBase(tenantId, officeId)}/${encodeURIComponent(fileId)}`;
}

function workflowBase(tenantId: string, officeId: string): string {
  return `${officeBase(tenantId, officeId)}/modules/ops_files`;
}

const FileStageListSchema = FileStageDtoSchema.array();
const FileStageTransitionListSchema = FileStageTransitionDtoSchema.array();
const FileStageRequiredFieldListSchema = FileStageRequiredFieldDtoSchema.array();

/** Qrew Operational Files (`ops_files`) and linked financial read endpoints. */
export const opsFilesApi = {
  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/files */
  listFiles(
    tenantId: string,
    officeId: string,
    query: Partial<ListFilesQuery> = {},
    signal?: AbortSignal
  ): Promise<FileListDto> {
    return apiFetch(filesBase(tenantId, officeId), {
      query: { ...query },
      schema: FileListDtoSchema,
      signal,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/files -> 201 */
  createFile(tenantId: string, officeId: string, body: CreateFileRequest): Promise<FileDto> {
    return apiFetch(filesBase(tenantId, officeId), {
      method: "POST",
      body,
      schema: FileDtoSchema,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId} */
  getFile(
    tenantId: string,
    officeId: string,
    fileId: string,
    signal?: AbortSignal
  ): Promise<FileDto> {
    return apiFetch(filePath(tenantId, officeId, fileId), {
      schema: FileDtoSchema,
      signal,
    });
  },

  /** PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId} */
  updateFile(
    tenantId: string,
    officeId: string,
    fileId: string,
    body: UpdateFileRequest
  ): Promise<FileDto> {
    return apiFetch(filePath(tenantId, officeId, fileId), {
      method: "PATCH",
      body,
      schema: FileDtoSchema,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId}/move-stage */
  moveFileStage(
    tenantId: string,
    officeId: string,
    fileId: string,
    body: MoveFileStageRequest
  ): Promise<FileDto> {
    return apiFetch(`${filePath(tenantId, officeId, fileId)}/move-stage`, {
      method: "POST",
      body,
      schema: FileDtoSchema,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId}/complete */
  completeFile(tenantId: string, officeId: string, fileId: string): Promise<FileDto> {
    return apiFetch(`${filePath(tenantId, officeId, fileId)}/complete`, {
      method: "POST",
      schema: FileDtoSchema,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId}/cancel */
  cancelFile(tenantId: string, officeId: string, fileId: string): Promise<FileDto> {
    return apiFetch(`${filePath(tenantId, officeId, fileId)}/cancel`, {
      method: "POST",
      schema: FileDtoSchema,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId}/archive */
  archiveFile(tenantId: string, officeId: string, fileId: string): Promise<FileDto> {
    return apiFetch(`${filePath(tenantId, officeId, fileId)}/archive`, {
      method: "POST",
      schema: FileDtoSchema,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/files/{fileId}/history */
  listFileHistory(
    tenantId: string,
    officeId: string,
    fileId: string,
    signal?: AbortSignal
  ): Promise<FileStageHistoryListDto> {
    return apiFetch(`${filePath(tenantId, officeId, fileId)}/history`, {
      schema: FileStageHistoryListDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/workflow */
  getWorkflow(
    tenantId: string,
    officeId: string,
    signal?: AbortSignal
  ): Promise<FileWorkflowDto> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/workflow`, {
      schema: FileWorkflowDtoSchema,
      signal,
    });
  },

  /** POST /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/stages -> 201 */
  createStage(
    tenantId: string,
    officeId: string,
    body: CreateFileStageRequest
  ): Promise<FileStageDto> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/stages`, {
      method: "POST",
      body,
      schema: FileStageDtoSchema,
    });
  },

  /** PATCH /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/stages/{stageId} */
  updateStage(
    tenantId: string,
    officeId: string,
    stageId: string,
    body: UpdateFileStageRequest
  ): Promise<FileStageDto> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/stages/${encodeURIComponent(stageId)}`, {
      method: "PATCH",
      body,
      schema: FileStageDtoSchema,
    });
  },

  /** PUT /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/stages/reorder */
  reorderStages(
    tenantId: string,
    officeId: string,
    body: ReorderFileStagesRequest
  ): Promise<FileStageDto[]> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/stages/reorder`, {
      method: "PUT",
      body,
      schema: FileStageListSchema,
    });
  },

  /** DELETE /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/stages/{stageId} */
  retireStage(tenantId: string, officeId: string, stageId: string): Promise<FileStageDto> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/stages/${encodeURIComponent(stageId)}`, {
      method: "DELETE",
      schema: FileStageDtoSchema,
    });
  },

  /** PUT /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/transitions */
  replaceTransitions(
    tenantId: string,
    officeId: string,
    body: ReplaceFileStageTransitionsRequest
  ): Promise<FileStageTransitionDto[]> {
    return apiFetch(`${workflowBase(tenantId, officeId)}/transitions`, {
      method: "PUT",
      body,
      schema: FileStageTransitionListSchema,
    });
  },

  /** PUT /api/v1/tenants/{tenantId}/offices/{officeId}/modules/ops_files/stages/{stageId}/required-fields */
  setStageRequiredFields(
    tenantId: string,
    officeId: string,
    stageId: string,
    body: SetStageRequiredFieldsRequest
  ): Promise<FileStageRequiredFieldDto[]> {
    return apiFetch(
      `${workflowBase(tenantId, officeId)}/stages/${encodeURIComponent(stageId)}/required-fields`,
      {
        method: "PUT",
        body,
        schema: FileStageRequiredFieldListSchema,
      }
    );
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/expenses */
  listFileExpenses(
    tenantId: string,
    officeId: string,
    query: Partial<ListExpensesQuery> = {},
    signal?: AbortSignal
  ): Promise<ExpenseListDto> {
    return apiFetch(`${officeBase(tenantId, officeId)}/expenses`, {
      query: { ...query },
      schema: ExpenseListDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/requisitions */
  listFileRequisitions(
    tenantId: string,
    officeId: string,
    query: Partial<ListRequisitionsQuery> = {},
    signal?: AbortSignal
  ): Promise<RequisitionListDto> {
    return apiFetch(`${officeBase(tenantId, officeId)}/requisitions`, {
      query: { ...query },
      schema: RequisitionListDtoSchema,
      signal,
    });
  },

  /** GET /api/v1/tenants/{tenantId}/offices/{officeId}/finances/payments */
  listFilePayments(
    tenantId: string,
    officeId: string,
    query: Partial<ListPaymentsQuery> = {},
    signal?: AbortSignal
  ): Promise<PaymentListDto> {
    return apiFetch(`${officeBase(tenantId, officeId)}/finances/payments`, {
      query: { ...query },
      schema: PaymentListDtoSchema,
      signal,
    });
  },
};
