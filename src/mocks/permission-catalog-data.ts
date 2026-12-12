import {
  PermissionCatalogItemDtoSchema,
  PROPOSED_PERMISSION_KEYS,
  type PermissionCatalogItemDto,
} from "@/contracts";
import qrewPermissions from "./qrew-permissions.json";

/** Qrew's `PERMISSION_CATALOG_VERSION`. */
export const PERMISSION_CATALOG_VERSION = "1.0.0";

type ProposedKey = (typeof PROPOSED_PERMISSION_KEYS)[number];

/** Module and description for each proposed key (Qrew#23), in the shape Qrew's catalog uses. */
const PROPOSED_DETAILS: Record<ProposedKey, readonly [moduleKey: string, description: string]> = {
  "office.commerce.review.moderate": ["Commerce", "Moderate commerce review (proposed in Qrew#23)."],
  "office.commerce.supplier.archive": ["Commerce", "Archive commerce supplier (proposed in Qrew#23)."],
  "office.commerce.supplier.create": ["Commerce", "Create commerce supplier (proposed in Qrew#23)."],
  "office.commerce.supplier.read": ["Commerce", "Read commerce supplier (proposed in Qrew#23)."],
  "office.commerce.supplier.update": ["Commerce", "Update commerce supplier (proposed in Qrew#23)."],
  "office.finance.invoice_template.author_formula": ["Finance", "Author formula finance invoice template (proposed in Qrew#23)."],
  "office.finance.invoice_template.create": ["Finance", "Create finance invoice template (proposed in Qrew#23)."],
  "office.finance.invoice_template.delete": ["Finance", "Delete finance invoice template (proposed in Qrew#23)."],
  "office.finance.invoice_template.read": ["Finance", "Read finance invoice template (proposed in Qrew#23)."],
  "office.finance.invoice_template.update": ["Finance", "Update finance invoice template (proposed in Qrew#23)."],
  "office.finance.requisition.approve": ["Finance", "Approve finance requisition (proposed in Qrew#23)."],
  "office.finance.requisition.create": ["Finance", "Create finance requisition (proposed in Qrew#23)."],
  "office.finance.requisition.disburse": ["Finance", "Disburse finance requisition (proposed in Qrew#23)."],
  "office.finance.requisition.read": ["Finance", "Read finance requisition (proposed in Qrew#23)."],
  "office.finance.requisition.reject": ["Finance", "Reject finance requisition (proposed in Qrew#23)."],
  "office.finance.requisition.update_amount": ["Finance", "Update amount finance requisition (proposed in Qrew#23)."],
  "office.finance.wallet.read": ["Finance", "Read finance wallet (proposed in Qrew#23)."],
  "office.ops.file.advance_stage": ["Operations", "Advance stage ops file (proposed in Qrew#23)."],
  "office.ops.file.archive": ["Operations", "Archive ops file (proposed in Qrew#23)."],
  "office.ops.file.create": ["Operations", "Create ops file (proposed in Qrew#23)."],
  "office.ops.file.read": ["Operations", "Read ops file (proposed in Qrew#23)."],
  "office.ops.file.update": ["Operations", "Update ops file (proposed in Qrew#23)."],
  "office.settings.read": ["Office settings", "Read settings (proposed in Qrew#23)."],
  "office.settings.update": ["Office settings", "Update settings (proposed in Qrew#23)."],
  "office.workspace.activity.read": ["Workspace", "Read workspace activity (proposed in Qrew#23)."],
  "office.workspace.read": ["Workspace", "Read workspace (proposed in Qrew#23)."],
  "office.workspace.task.create": ["Workspace", "Create workspace task (proposed in Qrew#23)."],
  "office.workspace.task.read": ["Workspace", "Read workspace task (proposed in Qrew#23)."],
  "office.workspace.task.update": ["Workspace", "Update workspace task (proposed in Qrew#23)."],
  "platform.blueprint.read": ["Platform", "Read blueprint (proposed in Qrew#23)."],
  "platform.office.manage": ["Platform", "Manage office (proposed in Qrew#23)."],
  "platform.support.read": ["Platform", "Read support (proposed in Qrew#23)."],
  "platform.tenant.read_archived": ["Platform", "Read archived tenant (proposed in Qrew#23)."],
  "platform.theme.manage": ["Platform", "Manage theme (proposed in Qrew#23)."],
  "platform.theme.read": ["Platform", "Read theme (proposed in Qrew#23)."],
};

/**
 * What `GET /api/v1/permissions` serves: Qrew's active catalog entries (copied into
 * `qrew-permissions.json` from Qrew `5b846ff`; never add keys there by hand) followed by the
 * proposed keys, so mock role studios can assign the screens Qrew does not cover yet.
 */
export const MOCK_PERMISSIONS: readonly PermissionCatalogItemDto[] = PermissionCatalogItemDtoSchema.array().parse([
  ...qrewPermissions,
  ...PROPOSED_PERMISSION_KEYS.map((key, index) => ({
    id: `019a0000-0000-7000-9000-${String(index + 1).padStart(12, "0")}`,
    catalogCode: `PROPOSED_${String(index + 1).padStart(6, "0")}`,
    key,
    scopeType: key.startsWith("platform.") ? "platform" : "office",
    moduleKey: PROPOSED_DETAILS[key][0],
    description: PROPOSED_DETAILS[key][1],
    isActive: true,
  })),
]);

const KNOWN_KEYS: ReadonlySet<string> = new Set(MOCK_PERMISSIONS.map((item) => item.key));
const CATALOG_BY_KEY: ReadonlyMap<string, PermissionCatalogItemDto> = new Map(
  MOCK_PERMISSIONS.map((item) => [item.key, item] as const)
);

/** Drops keys that are neither in Qrew's catalog nor proposed, such as ones saved before #134. */
export function knownPermissions(permissions: readonly string[]): string[] {
  return [...new Set(permissions)].filter((key) => KNOWN_KEYS.has(key));
}

/**
 * Validates that every permission key exists in the active catalog and is eligible for the role's
 * scope (mirroring Qrew's CreateCustomRole / UpdateCustomRole rules).
 */
export function findInvalidRolePermissions(
  permissions: readonly string[],
  scopeType: "tenant" | "office"
): { readonly unknown: string[]; readonly ineligible: string[] } {
  const unknown: string[] = [];
  const ineligible: string[] = [];
  for (const key of permissions) {
    const item = CATALOG_BY_KEY.get(key);
    if (!item || !item.isActive) {
      unknown.push(key);
      continue;
    }
    if (key === "tenant.owner.transfer") {
      ineligible.push(key);
      continue;
    }
    if (scopeType === "office" && item.scopeType !== "office" && item.scopeType !== "shared") {
      ineligible.push(key);
      continue;
    }
    if (scopeType === "tenant" && item.scopeType === "platform") {
      ineligible.push(key);
    }
  }
  return { unknown, ineligible };
}
