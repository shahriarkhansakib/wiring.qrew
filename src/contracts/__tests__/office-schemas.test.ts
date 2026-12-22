import { describe, expect, it } from "vitest";
import {
  AdjustWalletRequestSchema,
  AdvanceOfficeFileStageRequestSchema,
  ApproveRequisitionRequestSchema,
  ArchiveOfficeClientRequestSchema,
  ArchiveOfficeFileRequestSchema,
  CreateExpenseCategoryRequestSchema,
  CreateExpenseRequestSchema,
  CreateOfficeClientRequestSchema,
  CreateOfficeFileRequestSchema,
  CreateRequisitionRequestSchema,
  CreateWalletRequestSchema,
  ExpenseCategoryTokenSchema,
  ExpenseDtoSchema,
  ExpenseTotalsDtoSchema,
  IsoDateTimeSchema,
  MAX_MONEY_MINOR,
  OFFICE_ERROR_CODES,
  OFFICE_PERMISSION_KEYS,
  OfficeClientDtoSchema,
  OfficeConfiguredFieldsSchema,
  OfficeFileDtoSchema,
  OfficeRouteParamsSchema,
  OfficeSettingsDtoSchema,
  OfficeStaffDtoSchema,
  RejectRequisitionRequestSchema,
  RequisitionDtoSchema,
  SettleWalletRequestSchema,
  UpdateExpenseCategoryRequestSchema,
  UpdateOfficeClientRequestSchema,
  UpdateOfficeFileRequestSchema,
  UpdateOfficeSettingsRequestSchema,
  UpdateOfficeStaffRequestSchema,
  VoidExpenseRequestSchema,
  WalletDtoSchema,
  WalletStatementDtoSchema,
  buildConfiguredFieldsSchema,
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

    it("validates Qrew wallets, statement, requisitions, expense categories, and expenses schemas", () => {
      const wallet = WalletDtoSchema.parse({
        id: UUID_V7_WALLET,
        ownerMembershipId: UUID_V7_USER,
        name: "Golam Moula",
        balanceMinor: -31665900,
        createdAt: "2026-12-03T10:00:00.000Z",
      });
      expect(wallet.balanceMinor).toBe(-31665900);

      const statement = WalletStatementDtoSchema.parse({
        items: [
          {
            id: UUID_V7_TXN,
            walletId: UUID_V7_WALLET,
            kind: "disbursement",
            amountMinor: 567700,
            balanceAfterMinor: -31665900,
            requisitionId: UUID_V7_REQ,
            expenseId: null,
            reason: null,
            note: "Disbursed",
            performedBy: UUID_V7_STAFF,
            createdAt: "2026-12-03T10:00:00.000Z",
          },
        ],
        meta: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1 },
        balanceMinor: -31665900,
      });
      expect(statement.balanceMinor).toBe(-31665900);

      const req = RequisitionDtoSchema.parse({
        id: UUID_V7_REQ,
        number: "REQ-0001",
        walletId: UUID_V7_WALLET,
        fileId: UUID_V7_FILE,
        requestedBy: UUID_V7_USER,
        requestedAmountMinor: 500000,
        approvedAmountMinor: 400000,
        purpose: "Port clearance fees",
        status: "disbursed",
        decisions: [
          {
            step: 1,
            decision: "approve",
            decidedBy: UUID_V7_STAFF,
            reason: "Approved partial",
            createdAt: "2026-12-03T09:00:00.000Z",
          },
        ],
        disbursedBy: UUID_V7_STAFF,
        disbursedAt: "2026-12-03T10:00:00.000Z",
        createdAt: "2026-12-03T08:00:00.000Z",
      });
      expect(req.approvedAmountMinor).toBe(400000);

      expect(ApproveRequisitionRequestSchema.parse({ approvedAmountMinor: 400000 }).approvedAmountMinor).toBe(400000);
      expect(RejectRequisitionRequestSchema.parse({ reason: "Over budget" }).reason).toBe("Over budget");
      expect(SettleWalletRequestSchema.parse({ kind: "return", amountMinor: 5000 }).kind).toBe("return");
      expect(AdjustWalletRequestSchema.parse({ amountMinor: -1000, reason: "Correction" }).amountMinor).toBe(-1000);
      expect(CreateWalletRequestSchema.parse({ ownerMembershipId: UUID_V7_USER }).ownerMembershipId).toBe(UUID_V7_USER);
      expect(ExpenseCategoryTokenSchema.parse("fuel_cost")).toBe("FUEL_COST");
      expect(CreateExpenseCategoryRequestSchema.parse({ name: "Fuel", token: "fuel" }).token).toBe("FUEL");
      expect(UpdateExpenseCategoryRequestSchema.parse({ name: "Fuel & Gas" }).name).toBe("Fuel & Gas");
      expect(VoidExpenseRequestSchema.parse({ reason: "Duplicate entry" }).reason).toBe("Duplicate entry");

      const exp = ExpenseDtoSchema.parse({
        id: UUID_V7_EXP,
        number: "EXP-0001",
        walletId: UUID_V7_WALLET,
        categoryId: UUID_V7_STAFF,
        categoryToken: "FUEL",
        categoryName: "Fuel",
        amountMinor: 32432400,
        description: "Customs clearance",
        spentOn: "2026-12-03",
        fileId: UUID_V7_FILE,
        clientId: UUID_V7_CLIENT,
        status: "recorded",
        voidReason: null,
        voidedAt: null,
        createdBy: UUID_V7_USER,
        createdAt: "2026-12-03T09:00:00.000Z",
      });
      expect(exp.amountMinor).toBe(32432400);

      const totals = ExpenseTotalsDtoSchema.parse({
        fileId: UUID_V7_FILE,
        from: null,
        to: null,
        categories: [{ categoryId: UUID_V7_STAFF, token: "FUEL", name: "Fuel", totalMinor: 32432400 }],
      });
      expect(totals.categories[0]?.totalMinor).toBe(32432400);
    });

    it("accepts nullable labels on OfficeFileDto and validates Client and Staff DTOs", () => {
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
        CreateRequisitionRequestSchema.parse({
          fileId: UUID_V7_FILE,
          purpose: "Port clearance fees",
          amountMinor: 567700,
        }).amountMinor
      ).toBe(567700);

      expect(
        CreateExpenseRequestSchema.parse({
          categoryId: UUID_V7_STAFF,
          fileId: UUID_V7_FILE,
          amountMinor: 120000,
          description: "Customs handling",
          spentOn: "2026-12-03",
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
      expect(OFFICE_PERMISSION_KEYS.requisitionsApprove).toBe("office.requisition.approve");
      expect(OFFICE_PERMISSION_KEYS.requisitionsDisburse).toBe("office.requisition.disburse");
      expect(OFFICE_PERMISSION_KEYS.expenseCategoriesManage).toBe("office.expense_category.manage");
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
        CreateRequisitionRequestSchema.parse({
          purpose: "Max ceiling disbursement",
          amountMinor: MAX_MONEY_MINOR,
        }).amountMinor
      ).toBe(MAX_MONEY_MINOR);
      expect(AdjustWalletRequestSchema.parse({ amountMinor: -1, reason: "Rounding" }).amountMinor).toBe(-1);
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
      const wallet = WalletDtoSchema.parse({
        id: UUID_V7_WALLET,
        ownerMembershipId: UUID_V7_USER,
        name: "Golam Moula",
        balanceMinor: -MAX_MONEY_MINOR,
        createdAt: "2026-12-03T10:00:00.000Z",
      });
      expect(wallet.balanceMinor).toBe(-MAX_MONEY_MINOR);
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

    it("rejects zero, negative, float, and over-max amounts on requisitions, expenses, and adjustments", () => {
      for (const badAmount of [0, -100, 12.5, MAX_MONEY_MINOR + 1]) {
        expect(
          CreateRequisitionRequestSchema.safeParse({
            purpose: "Invalid amount",
            amountMinor: badAmount,
          }).success
        ).toBe(false);

        expect(
          CreateExpenseRequestSchema.safeParse({
            categoryId: UUID_V7_STAFF,
            amountMinor: badAmount,
            description: "Invalid expense",
          }).success
        ).toBe(false);
      }
      expect(AdjustWalletRequestSchema.safeParse({ amountMinor: 0, reason: "Zero" }).success).toBe(false);
      expect(AdjustWalletRequestSchema.safeParse({ amountMinor: 100, reason: "   " }).success).toBe(false);
      expect(RejectRequisitionRequestSchema.safeParse({ reason: "   " }).success).toBe(false);
      expect(VoidExpenseRequestSchema.safeParse({ reason: "   " }).success).toBe(false);
      expect(ExpenseCategoryTokenSchema.safeParse("1BAD").success).toBe(false);
    });

    it("rejects unknown statuses on requisitions", () => {
      expect(
        RequisitionDtoSchema.safeParse({
          id: UUID_V7_REQ,
          number: "REQ-0001",
          walletId: UUID_V7_WALLET,
          fileId: UUID_V7_FILE,
          requestedBy: UUID_V7_USER,
          requestedAmountMinor: 100,
          approvedAmountMinor: null,
          purpose: "Test",
          status: "unknown_status",
          decisions: [],
          disbursedBy: null,
          disbursedAt: null,
          createdAt: "2026-12-03T08:00:00.000Z",
        }).success
      ).toBe(false);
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
        CreateRequisitionRequestSchema.safeParse({
          purpose: "Client must not choose currency",
          currency: "USD",
          amountMinor: 1000,
        }).success
      ).toBe(false);

      expect(
        CreateExpenseRequestSchema.safeParse({
          categoryId: UUID_V7_STAFF,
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
  });
});
