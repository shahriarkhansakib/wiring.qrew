import {
  CurrencyCodeSchema,
  OFFICE_ERROR_CODES as CODES,
  OfficeRouteParamsSchema,
  type CurrencyCode,
  type ExpenseCategoryDto,
  type ExpenseDto,
  type OfficeClientDto,
  type OfficeConfiguredFieldRule,
  type OfficeFacilityConfigDto,
  type OfficeFileDto,
  type OfficeStaffDto,
  type PaginationMeta,
  type PaginationQuery,
  type RequisitionDto,
  type WalletDto,
  type WalletTransactionDto,
} from "@/contracts";
import { type DataStore } from "@/lib/data-store";
import type { OfficePageId, OfficeWorkspaceConfig } from "@/lib/office-sections-config";
import { getDefaultPublishedWorkflowVersion } from "@/lib/store/workflows";
import type { WorkflowVersionRecord } from "@/lib/types";
import { getMockDb } from "./db";
import { errorResponse, validationErrorResponse } from "./http";
import { seedOfficeEcommerceState } from "./office-ecommerce-seed";
import type { OfficeEcommerceMockState } from "./office-ecommerce-state";
import { seedDefaultExpenseCategories, seedDefaultWalletTransactions } from "./office-financials-helpers";

export interface OfficeWorkflowStage {
  key: string;
  label: string;
  isTerminal: boolean;
  next: readonly string[];
}

export interface OfficeWorkflowVersion {
  workflowId: string;
  workflowVersionId: string;
  stages: readonly OfficeWorkflowStage[];
}

export interface OfficeMockState {
  officeId: string;
  currency: CurrencyCode;
  settingsUpdatedAt: string;
  defaultWorkflowVersionId: string;
  workflowVersions: Map<string, OfficeWorkflowVersion>;
  files: OfficeFileDto[];
  clients: OfficeClientDto[];
  staffs: OfficeStaffDto[];
  requisitions: RequisitionDto[];
  expenseCategories: ExpenseCategoryDto[];
  expenses: ExpenseDto[];
  wallets: WalletDto[];
  transactions: WalletTransactionDto[];
  ecommerce: OfficeEcommerceMockState;
  configDraft: OfficeWorkspaceConfig | null;
  configFacilityDraft: OfficeFacilityConfigDto | null;
  configVersion: number;
  configUpdatedAt: string;
  configPublishedAt: string | null;
  seq: { file: number; client: number; req: number; exp: number; staff: number };
}

const STORE_STATES = new WeakMap<DataStore, Map<string, OfficeMockState>>();
let uuidCounter = 1;

/** Generates a valid RFC 9562 UUIDv7 string that passes `UuidV7Schema`. */
export function newUuidV7(): string {
  const ts = Date.now();
  const hi = Math.floor(ts / 0x10000)
    .toString(16)
    .padStart(8, "0");
  const mid = (ts & 0xffff).toString(16).padStart(4, "0");
  const seq = (uuidCounter++ & 0x0fff).toString(16).padStart(3, "0");
  const randA = `7${seq}`;
  const randB = (0x8000 | ((uuidCounter * 37) & 0x3fff)).toString(16).padStart(4, "0");
  const tail = `${(uuidCounter * 97 + 0x100000).toString(16).padStart(12, "0")}`.slice(-12);
  return `${hi}-${mid}-${randA}-${randB}-${tail}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function searchParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams.entries());
}

export function paginate<T>(
  all: T[],
  query: PaginationQuery
): { items: T[]; meta: PaginationMeta } {
  const { page, pageSize } = query;
  const start = (page - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize),
    meta: {
      page,
      pageSize,
      totalItems: all.length,
      totalPages: Math.ceil(all.length / pageSize),
    },
  };
}

export async function parseJsonBody(
  request: Request
): Promise<{ body: unknown } | { response: Response }> {
  try {
    return { body: (await request.json()) as unknown };
  } catch {
    return {
      response: errorResponse(400, "VALIDATION_ERROR", "Request body must be valid JSON"),
    };
  }
}

const CORE_DTO_FIELD_KEYS: Readonly<Record<string, ReadonlySet<string>>> = {
  files: new Set(["fileCode", "title", "clientName", "status"]),
  customers: new Set(["name"]),
  staffs: new Set(["name", "email", "officeRole", "status", "assignedAt"]),
  products: new Set(["name", "sku", "price", "category", "description", "minimum"]),
  suppliers: new Set(["name", "contactPerson", "email", "phone", "address", "website", "notes", "status"]),
  orders: new Set(["customer", "email", "phone", "address", "shippingMethod", "paymentStatus", "status"]),
};

export function getOfficePageFields(
  db: DataStore,
  officeId: string,
  pageId: OfficePageId
): OfficeConfiguredFieldRule[] {
  const page = db.getOfficeWorkspaceConfig(officeId).pages[pageId];
  const coreKeys = CORE_DTO_FIELD_KEYS[pageId];
  return (page?.fields ?? [])
    .filter((field) => !field.isSystem && !coreKeys?.has(field.key))
    .map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      required: field.required,
      options: field.options,
    }));
}

function toOfficeWorkflowVersion(version: WorkflowVersionRecord): OfficeWorkflowVersion {
  const nextByStateId = new Map<string, string[]>();
  const keyByStateId = new Map(version.states.map((s) => [s.id, s.key]));

  for (const state of version.states) {
    nextByStateId.set(state.id, []);
  }
  for (const transition of version.transitions) {
    const targetKey = keyByStateId.get(transition.targetStateId);
    if (targetKey) {
      nextByStateId.get(transition.sourceStateId)?.push(targetKey);
    }
  }

  return {
    workflowId: version.workflowId,
    workflowVersionId: version.id,
    stages: version.states.map((state) => ({
      key: state.key,
      label: state.label,
      isTerminal: state.type === "final",
      next: nextByStateId.get(state.id) ?? [],
    })),
  };
}

/** Registers a newly published QrewFlow version in an initialized office mock state. */
export function syncPublishedWorkflowVersion(
  db: DataStore,
  officeId: string,
  version: WorkflowVersionRecord
): void {
  const state = STORE_STATES.get(db)?.get(officeId);
  if (!state) return;
  if (!state.workflowVersions.has(version.id)) {
    state.workflowVersions.set(version.id, toOfficeWorkflowVersion(version));
  }
}

export const DEFAULT_OFFICE_CURRENCY = "BDT" as const;
function seedOfficeState(db: DataStore, officeId: string): OfficeMockState {
  const currency: CurrencyCode = CurrencyCodeSchema.parse(DEFAULT_OFFICE_CURRENCY);
  const createdAt = "2026-12-01T08:00:00.000Z";

  const { workflow, version } = getDefaultPublishedWorkflowVersion(db, officeId);
  const workflowId = workflow.id;
  const workflowVersionId = version.id;
  const workflowVersions = new Map<string, OfficeWorkflowVersion>([
    [workflowVersionId, toOfficeWorkflowVersion(version)],
  ]);

  const rawStaff = db.getOfficeStaff(officeId);
  const staffs: OfficeStaffDto[] = rawStaff.slice(0, 4).map((member, index) => ({
    id: member.id,
    officeId,
    userId: member.userId,
    staffCode: `STF-${String(index + 1).padStart(3, "0")}`,
    name: member.user.name,
    email: member.user.email,
    officeRole: member.officeRole,
    staffStatus: "active",
    currency,
    walletBalanceMinor: index === 0 ? 50000 : 100000,
    fields: {},
    joinedAt: createdAt,
    updatedAt: createdAt,
  }));

  while (staffs.length < 2) {
    const idx = staffs.length + 1;
    staffs.push({
      id: newUuidV7(),
      officeId,
      userId: newUuidV7(),
      staffCode: `STF-${String(idx).padStart(3, "0")}`,
      name: idx === 1 ? "Staff Member" : "Office Owner",
      email: idx === 1 ? "staff@qrew.test" : "manager@qrew.test",
      officeRole: idx === 1 ? "Staff" : "Office Owner",
      staffStatus: "active",
      currency,
      walletBalanceMinor: idx === 1 ? 50000 : 100000,
      fields: {},
      joinedAt: createdAt,
      updatedAt: createdAt,
    });
  }

  const wallets: WalletDto[] = staffs.map((s) => ({
    id: newUuidV7(),
    ownerMembershipId: s.userId,
    name: s.name,
    balanceMinor: s.walletBalanceMinor,
    createdAt,
  }));

  const transactions = seedDefaultWalletTransactions(wallets, createdAt);

  const expenseCategories = seedDefaultExpenseCategories(createdAt);

  const clientId = newUuidV7();
  const clients: OfficeClientDto[] = [
    {
      id: clientId,
      officeId,
      code: "CLI-001",
      name: "Apex Shipping Lines Ltd.",
      lifecycleStatus: "active",
      fields: { category: "Shipping Agency", contactPerson: "Captain Rahim" },
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
  ];

  const fileId = newUuidV7();
  const files: OfficeFileDto[] = [
    {
      id: fileId,
      officeId,
      fileCode: "FILE-001",
      title: "MV Meghna Harmony Clearance",
      clientId,
      clientName: clients[0].name,
      workflowId,
      workflowVersionId,
      stageKey: "created",
      stageLabel: "Created",
      isTerminalStage: false,
      stageEnteredAt: createdAt,
      lifecycleStatus: "active",
      currency,
      totalExpensesMinor: 0,
      fields: {},
      attachments: [],
      invoices: [],
      createdAt,
      updatedAt: createdAt,
      archivedAt: null,
    },
  ];

  const requester = staffs[0];
  const requesterWallet = wallets[0];
  const requisitions: RequisitionDto[] = [
    {
      id: newUuidV7(),
      number: "REQ-0001",
      walletId: requesterWallet.id,
      fileId,
      requestedBy: requester.userId,
      requestedAmountMinor: 25000,
      approvedAmountMinor: null,
      purpose: "Port clearance advance",
      status: "pending",
      decisions: [],
      disbursedBy: null,
      disbursedAt: null,
      createdAt,
    },
  ];

  return {
    officeId,
    currency,
    settingsUpdatedAt: createdAt,
    defaultWorkflowVersionId: workflowVersionId,
    workflowVersions,
    files,
    clients,
    staffs,
    requisitions,
    expenseCategories,
    expenses: [],
    wallets,
    transactions,
    ecommerce: seedOfficeEcommerceState(db, officeId, currency, newUuidV7),
    configDraft: null,
    configFacilityDraft: null,
    configVersion: 1,
    configUpdatedAt: createdAt,
    configPublishedAt: createdAt,
    seq: { file: 2, client: 2, req: 2, exp: 1, staff: staffs.length + 1 },
  };
}

export function resolveOffice(
  db: DataStore,
  rawParams: Record<string, unknown>
): { state: OfficeMockState } | { response: Response } {
  const parsed = OfficeRouteParamsSchema.safeParse({ officeId: rawParams.officeId });
  if (!parsed.success) return { response: validationErrorResponse(parsed.error) };

  const targetId = parsed.data.officeId.toLowerCase();
  const office = db
    .getTenants()
    .flatMap((t) => db.getOfficesByTenant(t.id))
    .find((o) => o.id.toLowerCase() === targetId);
  if (!office) {
    return { response: errorResponse(404, CODES.officeNotFound, "Office not found") };
  }

  let byOffice = STORE_STATES.get(db);
  if (!byOffice) {
    byOffice = new Map();
    STORE_STATES.set(db, byOffice);
  }

  let state = byOffice.get(office.id);
  if (!state) {
    state = seedOfficeState(db, office.id);
    byOffice.set(office.id, state);
  }

  return { state };
}

/**
 * True when any money record exists in the office (non-zero wallet balance, requisition,
 * expense, or ledger transaction), locking the office currency against changes.
 */
export function hasOfficeMoneyRecords(state: OfficeMockState): boolean {
  return (
    state.wallets.some((w) => w.balanceMinor !== 0) ||
    state.requisitions.length > 0 || state.expenses.length > 0 ||
    state.transactions.length > 0 || state.ecommerce.products.length > 0 || state.ecommerce.orders.length > 0
  );
}

/** Who acts: the `x-mock-actor-user-id` header, else the signed-in persona, else a seeded one. */
export function resolveActor(
  request: Request,
  state: OfficeMockState
): { userId: string; name: string } {
  const headerId = request.headers.get("x-mock-actor-user-id")?.trim();
  if (headerId) {
    const match = state.staffs.find((s) => s.userId.toLowerCase() === headerId.toLowerCase());
    return match ? { userId: match.userId, name: match.name } : { userId: headerId, name: "Actor" };
  }
  const db = getMockDb();
  const me = db.getCurrentUser();
  // `staffs` holds only the first few people, so membership is read from the store.
  const worksHere = db.data.officeStaff.some(
    (s) => s.officeId === state.officeId && s.userId === me.id && s.status === "Active"
  );
  if (worksHere) return { userId: me.id, name: me.name };
  const fallback = state.staffs[1] ?? state.staffs[0];
  return { userId: fallback.userId, name: fallback.name };
}
