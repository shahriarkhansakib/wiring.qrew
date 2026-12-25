import type { ExpenseDto, PermissionKey, RequisitionDto, WalletDto, WalletsControls } from "@/contracts";
import { WalletsModuleConfigSchema } from "@/contracts";
import { can } from "@/lib/access";
import type { DataStore } from "@/lib/data-store";
import { getMockDb } from "./db";
import { buildAccessSnapshot } from "./handlers/access";
import { getOfficeModuleConfigState } from "./module-config-state";
import { resolveActor, type OfficeMockState } from "./office-state";

/** Any one of these shows everyone's records, as in Qrew's `modules/wallets/application/visibility.ts`. */
const SEES_EVERYONE = {
  wallet: ["office.wallet.read_all"],
  expense: ["office.expense.read_all"],
  requisition: [
    "office.requisition.read_all",
    "office.requisition.approve",
    "office.requisition.reject",
    "office.requisition.disburse",
  ],
} as const satisfies Record<string, readonly PermissionKey[]>;

interface OfficeContext {
  readonly tenantId: string;
  readonly officeRecord: { readonly id: string };
  readonly state: OfficeMockState;
}

const sameId = (a: string | null | undefined, b: string) => a?.toLowerCase() === b.toLowerCase();

/** What this session sees of an office's money. A colleague's record is filtered out, so it answers 404. */
export function visibleMoney(request: Request, { tenantId, officeRecord, state }: OfficeContext) {
  const snapshot = buildAccessSnapshot(getMockDb());
  const scope = { type: "office" as const, tenantId, officeId: officeRecord.id };
  const everyone = (kind: keyof typeof SEES_EVERYONE) =>
    SEES_EVERYONE[kind].some((key) => can(snapshot, key, scope).allowed);
  const me = resolveActor(request, state).userId;
  const ownWalletIds = new Set(
    state.wallets.filter((w) => sameId(w.ownerMembershipId, me)).map((w) => w.id.toLowerCase())
  );
  return {
    wallets: (): WalletDto[] =>
      everyone("wallet")
        ? [...state.wallets]
        : state.wallets.filter((w) => ownWalletIds.has(w.id.toLowerCase())),
    expenses: (): ExpenseDto[] =>
      everyone("expense")
        ? [...state.expenses]
        : state.expenses.filter((e) => ownWalletIds.has(e.walletId.toLowerCase())),
    requisitions: (): RequisitionDto[] =>
      everyone("requisition")
        ? [...state.requisitions]
        : state.requisitions.filter((r) => sameId(r.requestedBy, me)),
  };
}

export function getWalletsControls(db: DataStore, tenantId: string, officeId: string): WalletsControls {
  const { config } = getOfficeModuleConfigState(db, tenantId, officeId, "wallets");
  return WalletsModuleConfigSchema.safeParse(config).data?.controls ?? {};
}

/** Adds the facts whose switch is on; a fact is left out while its switch is off. */
export function flagRequisition(requisition: RequisitionDto, controls: WalletsControls): RequisitionDto {
  const { requestedBy, decisions, disbursedBy, approvedAmountMinor, requestedAmountMinor } = requisition;
  const byRequester =
    requestedBy !== null &&
    (disbursedBy === requestedBy ||
      decisions.some((d) => d.decision === "approve" && d.decidedBy === requestedBy));
  return {
    ...requisition,
    ...(controls.flagSelfApproval ? { decidedByRequester: byRequester } : {}),
    ...(controls.flagApprovalAboveRequest
      ? { approvedAboveRequest: (approvedAmountMinor ?? 0) > requestedAmountMinor }
      : {}),
  };
}
