import { describe, expect, it } from "vitest";
import {
  AdvanceOfficeFileStageRequestSchema,
  ArchiveOfficeClientRequestSchema,
  ArchiveOfficeFileRequestSchema,
  CreateOfficeClientRequestSchema,
  CreateOfficeExpenseRequestSchema,
  CreateOfficeFileRequestSchema,
  CreateOfficeRequisitionRequestSchema,
  IsoDateTimeSchema,
  MAX_MINOR_AMOUNT,
  OFFICE_ERROR_CODES,
  OFFICE_PERMISSION_KEYS,
  OfficeClientDtoSchema,
  OfficeConfiguredFieldsSchema,
  OfficeExpenseDtoSchema,
  OfficeFileDtoSchema,
  OfficeRequisitionDtoSchema,
  OfficeRouteParamsSchema,
  OfficeSettingsDtoSchema,
  OfficeStaffDtoSchema,
  OfficeWalletDtoSchema,
  OfficeWalletTransactionDtoSchema,
  TransitionOfficeRequisitionRequestSchema,
  TransitionRequisitionResponseSchema,
  UpdateOfficeClientRequestSchema,
  UpdateOfficeFileRequestSchema,
  UpdateOfficeRequisitionAmountRequestSchema,
  UpdateOfficeSettingsRequestSchema,
  UpdateOfficeStaffRequestSchema,
  buildConfiguredFieldsSchema,
  isValidRequisitionTransition,
  resolveRequisitionActionTarget,
  validateOfficeConfiguredFields,
  type OfficeConfiguredFieldRule,
} from "../index";

const UUID_V7_OFFICE = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a60";
const UUID_V7_USER = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a61";
const UUID_V7_FILE = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a62";
const UUID_V7_CLIENT = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a63";
const UUID_V7_WORKFLOW = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a64";
const UUID_V7_WORKFLOW_VERSION = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a74";
const UUID_V7_REQ = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a65";
const UUID_V7_EXP = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a66";
const UUID_V7_WALLET = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a67";
const UUID_V7_TXN = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a68";
const UUID_V7_STAFF = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a69";

const SAMPLE_CLIENT_FIELD_CONFIG: OfficeConfiguredFieldRule[] = [
  { key: "category", label: "Category", type: "select", required: true, options: ["Shipping Agency", "Freight Forwarder"] },
  { key: "contactPerson", label: "Contact Person", type: "text", required: true },
  { key: "email", label: "Email", type: "email", required: false },
  { key: "creditLimit", label: "Credit Limit", type: "number", required: false },
  { key: "vip", label: "VIP Client", type: "checkbox", required: false },
];

describe("Office workspace proposed Zod schemas", () => {
  describe("happy paths", () => {
    it("validates OfficeRouteParamsSchema with a UUIDv7 officeId", () => {
      const parsed = OfficeRouteParamsSchema.parse({ officeId: UUID_V7_OFFICE });
      expect(parsed.officeId).toBe(UUID_V7_OFFICE);
    });

    it("validates dynamic OfficeConfiguredFieldsSchema and config-driven validator", () => {
      const parsed = OfficeConfiguredFieldsSchema.parse({
        category: "Shipping Agency",
        contactPerson: "Golam Moula",
        creditLimit: 50000,
        vip: true,
        notes: null,
      });
      expect(parsed.category).toBe("Shipping Agency");
      expect(parsed.creditLimit).toBe(50000);

      const validated = validateOfficeConfiguredFields(
        {
          category: "Shipping Agency",
          contactPerson: "Golam Moula",
          email: "golammoula927@gmail.com",
          creditLimit: 50000,
          vip: true,
        },
        SAMPLE_CLIENT_FIELD_CONFIG
      );
      expect(validated.valid).toBe(true);
      expect(validated.details).toEqual([]);
    });

    it("validates OfficeFileDto with QrewFlow workflowVersionId and file request schemas", () => {
      const fileDto = OfficeFileDtoSchema.parse({
        id: UUID_V7_FILE,
        officeId: UUID_V7_OFFICE,
        fileCode: "FILE-122602",
        title: "f2",
        clientId: UUID_V7_CLIENT,
        clientName: "c1",
        workflowId: UUID_V7_WORKFLOW,
        workflowVersionId: UUID_V7_WORKFLOW_VERSION,
        stageKey: "completed",
        stageLabel: "Completed",
        isTerminalStage: true,
        stageEnteredAt: "2026-12-05T06:00:00.000Z",
        lifecycleStatus: "active",
        currency: "USD",
        totalExpensesMinor: 32455800,
        fields: { vesselName: "MV Meghna Harmony" },
        attachments: [],
        invoices: [],
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-05T06:00:00.000Z",
        archivedAt: null,
      });
      expect(fileDto.workflowVersionId).toBe(UUID_V7_WORKFLOW_VERSION);
      expect(fileDto.totalExpensesMinor).toBe(32455800);
      expect(fileDto.isTerminalStage).toBe(true);

      expect(
        CreateOfficeFileRequestSchema.parse({
          fileCode: "FILE-122603",
          title: "f3",
          clientId: UUID_V7_CLIENT,
          workflowId: UUID_V7_WORKFLOW,
          workflowVersionId: UUID_V7_WORKFLOW_VERSION,
          fields: { priority: "High" },
        }).workflowVersionId
      ).toBe(UUID_V7_WORKFLOW_VERSION);

      expect(UpdateOfficeFileRequestSchema.parse({ title: "Updated f3" }).title).toBe("Updated f3");
      expect(
        AdvanceOfficeFileStageRequestSchema.parse({ targetStageKey: "completed" }).targetStageKey
      ).toBe("completed");
      expect(ArchiveOfficeFileRequestSchema.parse({ archived: true }).archived).toBe(true);
    });

    it("validates allowed requisition state transitions and atomic disburse response", () => {
      expect(isValidRequisitionTransition("pending", resolveRequisitionActionTarget("approve"))).toBe(true);
      expect(isValidRequisitionTransition("pending", resolveRequisitionActionTarget("reject"))).toBe(true);
      expect(isValidRequisitionTransition("approved", resolveRequisitionActionTarget("disburse"))).toBe(true);
      expect(isValidRequisitionTransition("approved", resolveRequisitionActionTarget("reject"))).toBe(true);

      const requisition = OfficeRequisitionDtoSchema.parse({
        id: UUID_V7_REQ,
        officeId: UUID_V7_OFFICE,
        requisitionNo: "REQ-001",
        requestedByUserId: UUID_V7_USER,
        requestedByName: "Golam Moula",
        fileId: UUID_V7_FILE,
        fileLabel: "FILE-122602",
        purpose: "Port clearance fees",
        currency: "USD",
        amountMinor: 567700,
        status: "disbursed",
        decidedBy: UUID_V7_STAFF,
        decidedByName: "Finance Lead",
        decidedAt: "2026-12-03T09:00:00.000Z",
        rejectionReason: null,
        fields: { category: "Port & Customs" },
        requestedAt: "2026-12-03T08:00:00.000Z",
        disbursedAt: "2026-12-03T10:00:00.000Z",
        updatedAt: "2026-12-03T10:00:00.000Z",
      });

      const ledgerTransaction = OfficeWalletTransactionDtoSchema.parse({
        id: UUID_V7_TXN,
        officeId: UUID_V7_OFFICE,
        walletId: UUID_V7_WALLET,
        userId: UUID_V7_USER,
        type: "credit",
        currency: "USD",
        amountMinor: 567700,
        balanceAfterMinor: -31665900,
        description: "Disbursed funds for Req: Port clearance fees",
        referenceType: "requisition",
        referenceId: UUID_V7_REQ,
        occurredAt: "2026-12-03T10:00:00.000Z",
      });

      const wallet = OfficeWalletDtoSchema.parse({
        id: UUID_V7_WALLET,
        officeId: UUID_V7_OFFICE,
        userId: UUID_V7_USER,
        staffName: "Golam Moula",
        staffEmail: "golammoula927@gmail.com",
        officeRole: "Owner",
        staffStatus: "active",
        currency: "USD",
        balanceMinor: -31665900,
        updatedAt: "2026-12-03T10:00:00.000Z",
      });

      const disbursed = TransitionRequisitionResponseSchema.parse({
        requisition,
        ledgerTransaction,
      });
      expect(disbursed.ledgerTransaction?.type).toBe("credit");
      expect(wallet.balanceMinor).toBe(-31665900);

      const approved = TransitionRequisitionResponseSchema.parse({
        requisition: { ...requisition, status: "approved", disbursedAt: null },
        ledgerTransaction: null,
      });
      expect(approved.ledgerTransaction).toBeNull();

      const rejected = TransitionRequisitionResponseSchema.parse({
        requisition: {
          ...requisition,
          status: "rejected",
          disbursedAt: null,
          rejectionReason: "Duplicate request",
        },
        ledgerTransaction: null,
      });
      expect(rejected.requisition.rejectionReason).toBe("Duplicate request");
      expect(
        TransitionOfficeRequisitionRequestSchema.parse({
          action: "reject",
          rejectionReason: "Over budget",
        }).rejectionReason
      ).toBe("Over budget");
    });

    it("accepts nullable labels when clientId or fileId is null and expense_reversal ledger entries", () => {
      const unlinkedFile = OfficeFileDtoSchema.parse({
        id: UUID_V7_FILE,
        officeId: UUID_V7_OFFICE,
        fileCode: "FILE-122609",
        title: "Internal File",
        clientId: null,
        clientName: null,
        workflowId: null,
        workflowVersionId: null,
        stageKey: "created",
        stageLabel: "Created",
        isTerminalStage: false,
        stageEnteredAt: "2026-12-05T06:00:00+06:00",
        lifecycleStatus: "active",
        currency: "BDT",
        totalExpensesMinor: 0,
        fields: {},
        attachments: [],
        invoices: [],
        createdAt: "2026-12-03T00:00:00Z",
        updatedAt: "2026-12-05T06:00:00Z",
        archivedAt: null,
      });
      expect(unlinkedFile.clientId).toBeNull();
      expect(unlinkedFile.clientName).toBeNull();

      const unlinkedReq = OfficeRequisitionDtoSchema.parse({
        id: UUID_V7_REQ,
        officeId: UUID_V7_OFFICE,
        requisitionNo: "REQ-002",
        requestedByUserId: UUID_V7_USER,
        requestedByName: "Golam Moula",
        fileId: null,
        fileLabel: null,
        purpose: "General office supplies",
        currency: "BDT",
        amountMinor: 150000,
        status: "pending",
        decidedBy: null,
        decidedByName: null,
        decidedAt: null,
        rejectionReason: null,
        fields: {},
        requestedAt: "2026-12-03T08:00:00.000Z",
        disbursedAt: null,
        updatedAt: "2026-12-03T08:00:00.000Z",
      });
      expect(unlinkedReq.fileLabel).toBeNull();

      const unlinkedExp = OfficeExpenseDtoSchema.parse({
        id: UUID_V7_EXP,
        officeId: UUID_V7_OFFICE,
        recordNo: "REC-002",
        spentByUserId: UUID_V7_USER,
        spentByName: "Golam Moula",
        fileId: null,
        fileLabel: null,
        currency: "BDT",
        amountMinor: 50000,
        description: "Courier",
        lifecycleStatus: "active",
        fields: {},
        spentAt: "2026-12-03T09:00:00.000Z",
        createdAt: "2026-12-03T09:00:00.000Z",
      });
      expect(unlinkedExp.fileLabel).toBeNull();

      const reversalTxn = OfficeWalletTransactionDtoSchema.parse({
        id: UUID_V7_TXN,
        officeId: UUID_V7_OFFICE,
        walletId: UUID_V7_WALLET,
        userId: UUID_V7_USER,
        type: "credit",
        currency: "BDT",
        amountMinor: 50000,
        balanceAfterMinor: -150000,
        description: "Reversal for archived expense REC-002",
        referenceType: "expense_reversal",
        referenceId: UUID_V7_EXP,
        occurredAt: "2026-12-03T11:00:00.000Z",
      });
      expect(reversalTxn.referenceType).toBe("expense_reversal");
      expect(reversalTxn.balanceAfterMinor).toBe(-150000);
    });

    it("validates Expense, Client, and Staff DTOs and write payloads", () => {
      const exp = OfficeExpenseDtoSchema.parse({
        id: UUID_V7_EXP,
        officeId: UUID_V7_OFFICE,
        recordNo: "REC-001",
        spentByUserId: UUID_V7_USER,
        spentByName: "Golam Moula",
        fileId: UUID_V7_FILE,
        fileLabel: "FILE-122602",
        currency: "USD",
        amountMinor: 32432400,
        description: "Customs clearance",
        lifecycleStatus: "active",
        fields: { category: "Port & Customs" },
        spentAt: "2026-12-03T09:00:00.000Z",
        createdAt: "2026-12-03T09:00:00.000Z",
      });
      expect(exp.amountMinor).toBe(32432400);

      const client = OfficeClientDtoSchema.parse({
        id: UUID_V7_CLIENT,
        officeId: UUID_V7_OFFICE,
        code: "CLI-001",
        name: "Apex Shipping Lines Ltd.",
        lifecycleStatus: "active",
        fields: { category: "Shipping Agency", contactPerson: "Captain Rahim" },
        createdAt: "2026-12-03T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
        archivedAt: null,
      });
      expect(client.lifecycleStatus).toBe("active");

      const staff = OfficeStaffDtoSchema.parse({
        id: UUID_V7_STAFF,
        officeId: UUID_V7_OFFICE,
        userId: UUID_V7_USER,
        staffCode: "STF-001",
        name: "Golam Moula",
        email: "golammoula927@gmail.com",
        officeRole: "Owner",
        staffStatus: "on_leave",
        currency: "BDT",
        walletBalanceMinor: 2500000,
        fields: { department: "Operations" },
        joinedAt: "2026-11-24T00:00:00.000Z",
        updatedAt: "2026-12-03T00:00:00.000Z",
      });
      expect(staff.staffStatus).toBe("on_leave");
      expect(staff.walletBalanceMinor).toBe(2500000);

      expect(
        CreateOfficeClientRequestSchema.parse({ name: "c1", fields: { phone: "+8801700000000" } }).name
      ).toBe("c1");
      expect(ArchiveOfficeClientRequestSchema.parse({ archived: true }).archived).toBe(true);
      expect(UpdateOfficeStaffRequestSchema.parse({ staffStatus: "active" }).staffStatus).toBe("active");
    });

    it("validates OfficeSettingsDto, UpdateOfficeSettingsRequest, and create requests without currency", () => {
      const settings = OfficeSettingsDtoSchema.parse({
        officeId: UUID_V7_OFFICE,
        currency: "BDT",
        updatedAt: "2026-12-08T05:00:00.000Z",
      });
      expect(settings.currency).toBe("BDT");

      const update = UpdateOfficeSettingsRequestSchema.parse({ currency: "USD" });
      expect(update.currency).toBe("USD");

      expect(
        CreateOfficeRequisitionRequestSchema.parse({
          fileId: UUID_V7_FILE,
          purpose: "Port clearance fees",
          amountMinor: 567700,
        }).amountMinor
      ).toBe(567700);

      expect(
        CreateOfficeExpenseRequestSchema.parse({
          fileId: UUID_V7_FILE,
          amountMinor: 120000,
          description: "Customs handling",
        }).amountMinor
      ).toBe(120000);

      expect(
        CreateOfficeFileRequestSchema.parse({
          fileCode: "FILE-122604",
          title: "f4",
        }).fileCode
      ).toBe("FILE-122604");
    });

    it("exports expected office error codes and permission keys", () => {
      expect(OFFICE_ERROR_CODES.recordArchived).toBe("OFFICE_RECORD_ARCHIVED");
      expect(OFFICE_ERROR_CODES.requisitionInvalidTransition).toBe("REQUISITION_INVALID_TRANSITION");
      expect(OFFICE_ERROR_CODES.fileStageInvalid).toBe("OFFICE_FILE_STAGE_INVALID");
      expect(OFFICE_ERROR_CODES.currencyLocked).toBe("OFFICE_CURRENCY_LOCKED");
      expect(OFFICE_PERMISSION_KEYS.filesManage).toBe("office.ops.file.update");
      expect(OFFICE_PERMISSION_KEYS.filesArchive).toBe("office.ops.file.archive");
      expect(OFFICE_PERMISSION_KEYS.settingsRead).toBe("office.settings.read");
      expect(OFFICE_PERMISSION_KEYS.settingsManage).toBe("office.settings.update");
      expect(Object.values(OFFICE_PERMISSION_KEYS)).toContain("office.ops.file.update");
      expect(Object.values(OFFICE_PERMISSION_KEYS)).toContain("office.ops.file.archive");
      expect(Object.values(OFFICE_PERMISSION_KEYS)).toContain("office.settings.read");
      expect(Object.values(OFFICE_PERMISSION_KEYS)).toContain("office.settings.update");
      expect(OFFICE_PERMISSION_KEYS.requisitionsApprove).toBe("office.finance.requisition.approve");
      expect(OFFICE_PERMISSION_KEYS.requisitionsDisburse).toBe("office.finance.requisition.disburse");
    });
  });

  describe("edge cases", () => {
    it("accepts partial configured field updates without requiring omitted required fields", () => {
      const partialResult = validateOfficeConfiguredFields(
        { creditLimit: 75000 },
        SAMPLE_CLIENT_FIELD_CONFIG,
        { partial: true }
      );
      expect(partialResult.valid).toBe(true);
      expect(partialResult.data?.creditLimit).toBe(75000);
    });

    it("accepts empty configured fields object and boundary MAX_MINOR_AMOUNT integers", () => {
      expect(OfficeConfiguredFieldsSchema.parse({})).toEqual({});
      expect(
        CreateOfficeRequisitionRequestSchema.parse({
          purpose: "Max ceiling disbursement",
          amountMinor: MAX_MINOR_AMOUNT,
        }).amountMinor
      ).toBe(MAX_MINOR_AMOUNT);
      expect(UpdateOfficeRequisitionAmountRequestSchema.parse({ amountMinor: 1 }).amountMinor).toBe(1);
    });

    it("rejects lowercase or unknown currency codes and allows repeating the same currency at schema level", () => {
      expect(UpdateOfficeSettingsRequestSchema.safeParse({ currency: "bdt" }).success).toBe(false);
      expect(UpdateOfficeSettingsRequestSchema.safeParse({ currency: "XXX" }).success).toBe(false);
      expect(
        OfficeSettingsDtoSchema.safeParse({
          officeId: UUID_V7_OFFICE,
          currency: "bdt",
          updatedAt: "2026-12-08T05:00:00.000Z",
        }).success
      ).toBe(false);
      expect(
        OfficeSettingsDtoSchema.safeParse({
          officeId: UUID_V7_OFFICE,
          currency: "XXX",
          updatedAt: "2026-12-08T05:00:00.000Z",
        }).success
      ).toBe(false);

      expect(UpdateOfficeSettingsRequestSchema.parse({ currency: "USD" }).currency).toBe("USD");
      expect(UpdateOfficeSettingsRequestSchema.parse({ currency: "USD" }).currency).toBe("USD");
    });

    it("allows signed negative wallet balances when expenses exceed disbursements", () => {
      const wallet = OfficeWalletDtoSchema.parse({
        id: UUID_V7_WALLET,
        officeId: UUID_V7_OFFICE,
        userId: UUID_V7_USER,
        staffName: "Golam Moula",
        staffEmail: "golammoula927@gmail.com",
        officeRole: "Owner",
        staffStatus: "active",
        currency: "USD",
        balanceMinor: -MAX_MINOR_AMOUNT,
        updatedAt: "2026-12-03T10:00:00.000Z",
      });
      expect(wallet.balanceMinor).toBe(-MAX_MINOR_AMOUNT);
    });
  });

  describe("error cases", () => {
    it("rejects unknown keys, missing required fields, and wrong value types in validateOfficeConfiguredFields", () => {
      const unknownKey = validateOfficeConfiguredFields(
        { category: "Shipping Agency", contactPerson: "Ali", rogueField: "nope" },
        SAMPLE_CLIENT_FIELD_CONFIG
      );
      expect(unknownKey.valid).toBe(false);
      expect(unknownKey.details[0]?.field).toBe("fields.rogueField");

      const missingRequired = validateOfficeConfiguredFields(
        { category: "Shipping Agency" },
        SAMPLE_CLIENT_FIELD_CONFIG
      );
      expect(missingRequired.valid).toBe(false);
      expect(missingRequired.details.some((d) => d.field === "fields.contactPerson")).toBe(true);

      const wrongTypes = validateOfficeConfiguredFields(
        {
          category: "Unknown Option",
          contactPerson: "Ali",
          creditLimit: "not-a-number",
          vip: "yes",
          email: "not-an-email",
        },
        SAMPLE_CLIENT_FIELD_CONFIG
      );
      expect(wrongTypes.valid).toBe(false);
      expect(wrongTypes.details.map((d) => d.field)).toEqual(
        expect.arrayContaining([
          "fields.category",
          "fields.creditLimit",
          "fields.vip",
          "fields.email",
        ])
      );

      expect(buildConfiguredFieldsSchema(SAMPLE_CLIENT_FIELD_CONFIG).safeParse({}).success).toBe(false);
    });

    it("rejects zero, negative, float, and over-max amounts on requisitions and expenses", () => {
      for (const badAmount of [0, -100, 12.5, MAX_MINOR_AMOUNT + 1]) {
        expect(
          CreateOfficeRequisitionRequestSchema.safeParse({
            purpose: "Invalid amount",
            amountMinor: badAmount,
          }).success
        ).toBe(false);

        expect(
          UpdateOfficeRequisitionAmountRequestSchema.safeParse({
            amountMinor: badAmount,
          }).success
        ).toBe(false);

        expect(
          CreateOfficeExpenseRequestSchema.safeParse({
            amountMinor: badAmount,
            description: "Invalid expense",
          }).success
        ).toBe(false);
      }
    });

    it("rejects unknown statuses on requisitions, files, and wallets", () => {
      expect(
        OfficeRequisitionDtoSchema.safeParse({
          id: UUID_V7_REQ,
          officeId: UUID_V7_OFFICE,
          requisitionNo: "REQ-001",
          requestedByUserId: UUID_V7_USER,
          requestedByName: "Golam Moula",
          fileId: UUID_V7_FILE,
          fileLabel: "FILE-122602",
          purpose: "Test",
          currency: "USD",
          amountMinor: 100,
          status: "unknown_status",
          lifecycleStatus: "active",
          fields: {},
          requestedAt: "2026-12-03T08:00:00.000Z",
          disbursedAt: null,
          updatedAt: "2026-12-03T08:00:00.000Z",
        }).success
      ).toBe(false);

      expect(
        TransitionOfficeRequisitionRequestSchema.safeParse({ action: "unknown" }).success
      ).toBe(false);
    });

    it("flags invalid requisition lifecycle transitions", () => {
      expect(isValidRequisitionTransition("pending", "disbursed")).toBe(false);
      expect(isValidRequisitionTransition("approved", "approved")).toBe(false);
      expect(isValidRequisitionTransition("disbursed", "approved")).toBe(false);
      expect(isValidRequisitionTransition("disbursed", "rejected")).toBe(false);
      expect(isValidRequisitionTransition("rejected", "approved")).toBe(false);
      expect(isValidRequisitionTransition("rejected", "disbursed")).toBe(false);
    });

    it("rejects empty update payloads and unknown strict keys", () => {
      expect(UpdateOfficeFileRequestSchema.safeParse({}).success).toBe(false);
      expect(UpdateOfficeClientRequestSchema.safeParse({}).success).toBe(false);
      expect(UpdateOfficeStaffRequestSchema.safeParse({}).success).toBe(false);

      expect(
        UpdateOfficeFileRequestSchema.safeParse({
          title: "Ok",
          unknownProp: true,
        }).success
      ).toBe(false);

      expect(
        TransitionOfficeRequisitionRequestSchema.safeParse({
          action: "disburse",
          extraField: "nope",
        }).success
      ).toBe(false);

      expect(
        CreateOfficeRequisitionRequestSchema.safeParse({
          purpose: "Client must not choose currency",
          currency: "USD",
          amountMinor: 1000,
        }).success
      ).toBe(false);

      expect(
        CreateOfficeExpenseRequestSchema.safeParse({
          currency: "USD",
          amountMinor: 1000,
          description: "Client must not choose currency",
        }).success
      ).toBe(false);

      expect(
        CreateOfficeFileRequestSchema.safeParse({
          fileCode: "FILE-122605",
          title: "No currency allowed",
          currency: "USD",
        }).success
      ).toBe(false);

      expect(
        UpdateOfficeSettingsRequestSchema.safeParse({
          currency: "BDT",
          extraField: "nope",
        }).success
      ).toBe(false);
    });

    it("rejects non-UUIDv7 office ids, invalid ISO datetimes, and invalid configured field keys or nested objects", () => {
      expect(
        OfficeRouteParamsSchema.safeParse({
          officeId: "550e8400-e29b-41d4-a716-446655440000",
        }).success
      ).toBe(false);

      expect(IsoDateTimeSchema.safeParse("banana").success).toBe(false);
      expect(IsoDateTimeSchema.safeParse("2026-12-03").success).toBe(false);
      expect(IsoDateTimeSchema.safeParse("2026-12-03T08:00:00Z").success).toBe(true);

      expect(OfficeConfiguredFieldsSchema.safeParse({ "123bad": "value" }).success).toBe(false);
      expect(OfficeConfiguredFieldsSchema.safeParse({ nested: { bad: true } }).success).toBe(false);
    });

    it("rejects missing rejectionReason on reject, mismatched TransitionRequisitionResponse, and non-positive ledger amountMinor", () => {
      expect(TransitionOfficeRequisitionRequestSchema.safeParse({ action: "reject" }).success).toBe(false);
      expect(
        TransitionOfficeRequisitionRequestSchema.safeParse({ action: "reject", rejectionReason: "   " }).success
      ).toBe(false);

      const baseReq = {
        id: UUID_V7_REQ,
        officeId: UUID_V7_OFFICE,
        requisitionNo: "REQ-003",
        requestedByUserId: UUID_V7_USER,
        requestedByName: "Golam Moula",
        fileId: null,
        fileLabel: null,
        purpose: "Test",
        currency: "USD",
        amountMinor: 1000,
        status: "disbursed" as const,
        decidedBy: UUID_V7_STAFF,
        decidedByName: "Approver",
        decidedAt: "2026-12-03T09:00:00.000Z",
        rejectionReason: null,
        fields: {},
        requestedAt: "2026-12-03T08:00:00.000Z",
        disbursedAt: "2026-12-03T10:00:00.000Z",
        updatedAt: "2026-12-03T10:00:00.000Z",
      };

      const sampleTxn = {
        id: UUID_V7_TXN,
        officeId: UUID_V7_OFFICE,
        walletId: UUID_V7_WALLET,
        userId: UUID_V7_USER,
        type: "credit" as const,
        currency: "USD",
        amountMinor: 1000,
        balanceAfterMinor: 1000,
        description: "Disbursement",
        referenceType: "requisition" as const,
        referenceId: UUID_V7_REQ,
        occurredAt: "2026-12-03T10:00:00.000Z",
      };

      expect(
        TransitionRequisitionResponseSchema.safeParse({
          requisition: baseReq,
          ledgerTransaction: null,
        }).success
      ).toBe(false);

      expect(
        TransitionRequisitionResponseSchema.safeParse({
          requisition: { ...baseReq, status: "approved", disbursedAt: null },
          ledgerTransaction: sampleTxn,
        }).success
      ).toBe(false);

      for (const badAmount of [0, -500]) {
        expect(
          OfficeWalletTransactionDtoSchema.safeParse({
            ...sampleTxn,
            amountMinor: badAmount,
          }).success
        ).toBe(false);
      }
    });
  });
});
