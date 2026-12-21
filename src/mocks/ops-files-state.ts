import type {
  FileDto,
  FileStageDto,
  FileStageHistoryEntryDto,
  FileStageRequiredFieldDto,
  FileStageTransitionDto,
  PaymentDto,
} from "@/contracts";
import type { ExpenseDto, RequisitionDto } from "@/contracts/qrew1/wallets";
import type { DataStore } from "@/lib/data-store";
import { FILE_STAGE_COLOR_OPTIONS } from "@/lib/file-stage-colors";
import { uuidV7 } from "@/lib/uuid-v7";
import { getCommerceOfficeState } from "./commerce-products-state";

export interface OpsFilesOfficeState {
  stages: FileStageDto[];
  transitions: FileStageTransitionDto[];
  requiredFields: FileStageRequiredFieldDto[];
  files: FileDto[];
  historyByFileId: Map<string, FileStageHistoryEntryDto[]>;
  expenses: ExpenseDto[];
  requisitions: RequisitionDto[];
  payments: PaymentDto[];
  nextFileNumber: number;
}

const STATE_BY_DB = new WeakMap<DataStore, Map<string, OpsFilesOfficeState>>();

function seedOpsFilesState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OpsFilesOfficeState {
  const now = "2026-03-01T10:00:00.000Z";
  const commerce = getCommerceOfficeState(db, tenantId, officeId);
  const firstClient = commerce.customers.find((c) => c.status === "active") ?? null;
  const secondClient =
    commerce.customers.find((c) => c.status === "active" && c.id !== firstClient?.id) ?? firstClient;

  const intakeId = uuidV7();
  const inProgressId = uuidV7();
  const reviewId = uuidV7();
  const readyId = uuidV7();

  const stages: FileStageDto[] = [
    {
      id: intakeId,
      tenantId,
      officeId,
      key: "intake",
      name: "Intake",
      color: FILE_STAGE_COLOR_OPTIONS[1]!.value,
      position: 0,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: inProgressId,
      tenantId,
      officeId,
      key: "in_progress",
      name: "In Progress",
      color: FILE_STAGE_COLOR_OPTIONS[2]!.value,
      position: 1,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: reviewId,
      tenantId,
      officeId,
      key: "review",
      name: "Review",
      color: FILE_STAGE_COLOR_OPTIONS[3]!.value,
      position: 2,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: readyId,
      tenantId,
      officeId,
      key: "ready_to_close",
      name: "Ready to Close",
      color: FILE_STAGE_COLOR_OPTIONS[4]!.value,
      position: 3,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const transitions: FileStageTransitionDto[] = [
    { id: uuidV7(), fromStageId: intakeId, toStageId: inProgressId, createdAt: now },
    { id: uuidV7(), fromStageId: inProgressId, toStageId: reviewId, createdAt: now },
    { id: uuidV7(), fromStageId: reviewId, toStageId: inProgressId, createdAt: now },
    { id: uuidV7(), fromStageId: reviewId, toStageId: readyId, createdAt: now },
  ];

  const requiredFields: FileStageRequiredFieldDto[] = [
    { id: uuidV7(), stageId: reviewId, fieldKey: "reference_code", createdAt: now },
    { id: uuidV7(), stageId: readyId, fieldKey: "reference_code", createdAt: now },
  ];

  const file1Id = uuidV7();
  const file2Id = uuidV7();
  const file3Id = uuidV7();
  const file4Id = uuidV7();

  const files: FileDto[] = [
    {
      id: file1Id,
      tenantId,
      officeId,
      number: 1,
      displayNumber: "FILE-0001",
      title: "MV Horizon Container Clearance",
      clientId: firstClient?.id ?? null,
      clientName: firstClient?.name ?? null,
      stageId: inProgressId,
      stageName: "In Progress",
      lifecycle: "open",
      fields: { priority: "Express" },
      createdBy: null,
      completedAt: null,
      cancelledAt: null,
      archivedAt: null,
      createdAt: "2026-03-02T09:00:00.000Z",
      updatedAt: "2026-03-03T11:30:00.000Z",
    },
    {
      id: file2Id,
      tenantId,
      officeId,
      number: 2,
      displayNumber: "FILE-0002",
      title: "Port Customs Inspection #88",
      clientId: secondClient?.id ?? null,
      clientName: secondClient?.name ?? null,
      stageId: intakeId,
      stageName: "Intake",
      lifecycle: "open",
      fields: { priority: "Standard", reference_code: "REF-8802" },
      createdBy: null,
      completedAt: null,
      cancelledAt: null,
      archivedAt: null,
      createdAt: "2026-03-04T08:15:00.000Z",
      updatedAt: "2026-03-04T08:15:00.000Z",
    },
    {
      id: file3Id,
      tenantId,
      officeId,
      number: 3,
      displayNumber: "FILE-0003",
      title: "Bulk Grain Release Q1",
      clientId: firstClient?.id ?? null,
      clientName: firstClient?.name ?? null,
      stageId: readyId,
      stageName: "Ready to Close",
      lifecycle: "completed",
      fields: { reference_code: "REF-7701", priority: "Standard" },
      createdBy: null,
      completedAt: "2026-03-05T16:00:00.000Z",
      cancelledAt: null,
      archivedAt: null,
      createdAt: "2026-03-01T10:00:00.000Z",
      updatedAt: "2026-03-05T16:00:00.000Z",
    },
    {
      id: file4Id,
      tenantId,
      officeId,
      number: 4,
      displayNumber: "FILE-0004",
      title: "Cancelled Charter Filing",
      clientId: secondClient?.id ?? null,
      clientName: secondClient?.name ?? null,
      stageId: intakeId,
      stageName: "Intake",
      lifecycle: "cancelled",
      fields: {},
      createdBy: null,
      completedAt: null,
      cancelledAt: "2026-03-06T12:00:00.000Z",
      archivedAt: "2026-03-06T14:00:00.000Z",
      createdAt: "2026-03-01T11:00:00.000Z",
      updatedAt: "2026-03-06T14:00:00.000Z",
    },
  ];

  const historyByFileId = new Map<string, FileStageHistoryEntryDto[]>([
    [
      file1Id,
      [
        {
          id: uuidV7(),
          fileId: file1Id,
          fromStageId: null,
          fromStageName: null,
          toStageId: intakeId,
          toStageName: "Intake",
          movedBy: null,
          note: "File opened",
          fieldsSnapshot: { priority: "Express" },
          movedAt: "2026-03-02T09:00:00.000Z",
        },
        {
          id: uuidV7(),
          fileId: file1Id,
          fromStageId: intakeId,
          fromStageName: "Intake",
          toStageId: inProgressId,
          toStageName: "In Progress",
          movedBy: null,
          note: "Assigned to port clearance desk",
          fieldsSnapshot: { priority: "Express" },
          movedAt: "2026-03-03T11:30:00.000Z",
        },
      ],
    ],
    [
      file2Id,
      [
        {
          id: uuidV7(),
          fileId: file2Id,
          fromStageId: null,
          fromStageName: null,
          toStageId: intakeId,
          toStageName: "Intake",
          movedBy: null,
          note: null,
          fieldsSnapshot: { priority: "Standard", reference_code: "REF-8802" },
          movedAt: "2026-03-04T08:15:00.000Z",
        },
      ],
    ],
    [
      file3Id,
      [
        {
          id: uuidV7(),
          fileId: file3Id,
          fromStageId: null,
          fromStageName: null,
          toStageId: intakeId,
          toStageName: "Intake",
          movedBy: null,
          note: null,
          fieldsSnapshot: { reference_code: "REF-7701", priority: "Standard" },
          movedAt: "2026-03-01T10:00:00.000Z",
        },
      ],
    ],
    [
      file4Id,
      [
        {
          id: uuidV7(),
          fileId: file4Id,
          fromStageId: null,
          fromStageName: null,
          toStageId: intakeId,
          toStageName: "Intake",
          movedBy: null,
          note: null,
          fieldsSnapshot: {},
          movedAt: "2026-03-01T11:00:00.000Z",
        },
      ],
    ],
  ]);

  const walletId = uuidV7();
  const categoryId = uuidV7();
  const methodId = uuidV7();

  const expenses: ExpenseDto[] = [
    {
      id: uuidV7(),
      number: "EXP-0001",
      walletId,
      categoryId,
      categoryToken: "PORT",
      categoryName: "Port & Customs Fees",
      amountMinor: 12500,
      description: "Terminal gate handling charge",
      spentOn: "2026-03-03",
      fileId: file1Id,
      clientId: firstClient?.id ?? null,
      status: "recorded",
      voidReason: null,
      voidedAt: null,
      createdBy: null,
      createdAt: "2026-03-03T12:00:00.000Z",
    },
  ];

  const requisitions: RequisitionDto[] = [
    {
      id: uuidV7(),
      number: "REQ-0001",
      walletId,
      fileId: file1Id,
      requestedBy: null,
      requestedAmountMinor: 25000,
      approvedAmountMinor: 25000,
      purpose: "Advance for customs duty & inspection",
      status: "disbursed",
      decisions: [
        {
          step: 1,
          decision: "approve",
          decidedBy: null,
          reason: null,
          createdAt: "2026-03-02T14:00:00.000Z",
        },
      ],
      disbursedBy: null,
      disbursedAt: "2026-03-02T15:00:00.000Z",
      createdAt: "2026-03-02T10:00:00.000Z",
    },
  ];

  const payments: PaymentDto[] = firstClient
    ? [
        {
          id: uuidV7(),
          clientId: firstClient.id,
          number: "MR-0001",
          fileId: file1Id,
          amountMinor: 50000,
          paidOn: "2026-03-03",
          methodId,
          methodName: "Bank transfer",
          reference: "TXN-9012",
          note: "Initial clearance retainer",
          status: "recorded",
          recordedBy: null,
          createdAt: "2026-03-03T09:30:00.000Z",
          voidedAt: null,
          voidedBy: null,
          voidReason: null,
        },
      ]
    : [];

  return {
    stages,
    transitions,
    requiredFields,
    files,
    historyByFileId,
    expenses,
    requisitions,
    payments,
    nextFileNumber: 5,
  };
}

export function getOpsFilesOfficeState(
  db: DataStore,
  tenantId: string,
  officeId: string
): OpsFilesOfficeState {
  let byOffice = STATE_BY_DB.get(db);
  if (!byOffice) {
    byOffice = new Map();
    STATE_BY_DB.set(db, byOffice);
  }
  const key = `${tenantId}:${officeId}`;
  let state = byOffice.get(key);
  if (!state) {
    state = seedOpsFilesState(db, tenantId, officeId);
    byOffice.set(key, state);
  }
  return state;
}

export function formatFileDisplayNumber(num: number): string {
  return `FILE-${String(num).padStart(4, "0")}`;
}
