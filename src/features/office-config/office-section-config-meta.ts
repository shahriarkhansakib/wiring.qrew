import type {
  OfficeClearableFieldPageId,
  OfficeConfigurablePageId,
  OfficeConfigWorkspaceDto,
  OfficeFacilityConfigDto,
  OfficePageConfigDto,
  OfficeRenamedFieldSummary,
  OfficeWorkspaceConfigDto,
} from "@/contracts";
import { sanitizeFieldKey, type OfficeFieldType } from "@/lib/office-sections-config";
import { terms } from "@/lib/terms";

export const ECOMMERCE_PAGE_LINKS: ReadonlyArray<{
  pageId: OfficeConfigurablePageId;
  configView: string;
}> = [
  { pageId: "dashboard", configView: "dashboard-config" },
  { pageId: "customers", configView: "customers-config" },
  { pageId: "products", configView: "products-config" },
  { pageId: "inventory", configView: "inventory-config" },
  { pageId: "suppliers", configView: "suppliers-config" },
  { pageId: "orders", configView: "orders-config" },
  { pageId: "staffs", configView: "staffs-config" },
];

export const STANDARD_PAGE_LINKS: ReadonlyArray<{
  pageId: OfficeConfigurablePageId;
  configView: string;
}> = [
  { pageId: "dashboard", configView: "dashboard-config" },
  { pageId: "customers", configView: "clients-config" },
  { pageId: "files", configView: "files-config" },
  { pageId: "financials", configView: "financials-config" },
  { pageId: "staffs", configView: "staffs-config" },
];

export const ACTION_META: Readonly<Record<string, { label: string; hint: string }>> = {
  add: { label: "Allow Add / Create", hint: "Show the primary Add button and creation modal." },
  view: { label: "Allow View Details", hint: "Show the eye button and clickable detail view." },
  edit: { label: "Allow Edit", hint: "Show edit controls for existing records." },
  delete: { label: "Allow Delete / Remove", hint: "Allow deleting or removing records." },
  archive: { label: "Allow Archive", hint: "Show Archive action in product row menus." },
  restore: { label: "Allow Restore", hint: "Allow restoring archived products." },
  deletePermanent: {
    label: "Allow Permanent Delete",
    hint: "Allow permanently deleting archived products.",
  },
  toggleStatus: {
    label: "Allow Activate / Deactivate",
    hint: "Allow toggling supplier status directly from the table.",
  },
  addStock: { label: "Allow Stock In", hint: "Show Add Stock action buttons." },
  reduceStock: { label: "Allow Stock Out", hint: "Show Reduce Stock action buttons." },
  viewHistory: { label: "Allow Product History Modal", hint: "Show per-product stock history." },
  showStockTab: { label: "Show Stock Tab", hint: "Display the live stock levels tab." },
  showHistoryTab: { label: "Show Stock History Tab", hint: "Display the movement audit tab." },
  showArchivedTab: { label: "Show Archived Toggle", hint: "Allow switching to archived products." },
  showSearch: { label: "Show Search Input", hint: "Display the search bar in the toolbar." },
  showFilters: { label: "Show Filter & Sort Controls", hint: "Display category/status/sort filters." },
  showStatusFilter: { label: "Show Status Filter", hint: "Display order status filter in toolbar." },
  showLayoutToggle: { label: "Show List / Grid Toggle", hint: "Allow switching between list and grid." },
  updateStatus: { label: "Allow Order Status Update", hint: "Allow changing order status inline." },
  showDateRangeFilter: {
    label: "Show Sales Date Range",
    hint: "Allow switching between 7, 30, and 90 days.",
  },
  showViewAllLinks: {
    label: "Show Panel Quick Links",
    hint: "Show View All / Inventory / View history buttons.",
  },
  editRole: { label: "Allow Role & Status Edit", hint: `Allow changing staff roles in ${terms.Office}.` },
  remove: { label: "Allow Staff Removal", hint: `Allow removing staff from this ${terms.office}.` },
};

export const LIST_META: Readonly<
  Record<string, { title: string; hint: string; itemPlaceholder: string }>
> = {
  categories: {
    title: "Product Categories",
    hint: "Options shown in Product forms and Products / Inventory category filters.",
    itemPlaceholder: "e.g. Electronics",
  },
  addReasons: {
    title: "Stock In Reasons",
    hint: "Options shown when adding stock in Inventory.",
    itemPlaceholder: "e.g. Warehouse Transfer",
  },
  reduceReasons: {
    title: "Stock Out Reasons",
    hint: "Options shown when reducing stock in Inventory.",
    itemPlaceholder: "e.g. Quality Rejection",
  },
  orderStatuses: {
    title: "Order Status Options",
    hint: "Fulfillment statuses available on Orders.",
    itemPlaceholder: "e.g. Ready for Pickup",
  },
  paymentStatuses: {
    title: "Payment Status Options",
    hint: "Payment statuses available when creating or editing Orders.",
    itemPlaceholder: "e.g. Partially Paid",
  },
  shippingMethods: {
    title: "Shipping Methods",
    hint: "Delivery methods available when creating or editing Orders.",
    itemPlaceholder: "e.g. Same-Day Courier",
  },
  statuses: {
    title: "Status Options",
    hint: "Available status values for records on this page.",
    itemPlaceholder: "e.g. On Hold",
  },
  roles: {
    title: `${terms.Office} Staff Roles`,
    hint: `Role choices available when assigning or editing ${terms.office} staff.`,
    itemPlaceholder: "e.g. Shift Coordinator",
  },
};

export const OFFICE_TARGET_VIEW: Readonly<Record<OfficeConfigurablePageId, string>> = {
  dashboard: "dashboard",
  customers: "clients",
  products: "products",
  inventory: "inventory",
  suppliers: "suppliers",
  orders: "orders",
  staffs: "staffs",
  files: "files",
  financials: "financials",
};

export const FIELD_TYPES: ReadonlyArray<{ value: OfficeFieldType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "tel", label: "Phone" },
  { value: "url", label: "URL" },
  { value: "date", label: "Date" },
  { value: "textarea", label: "Long Text" },
  { value: "select", label: "Dropdown Select" },
  { value: "checkbox", label: "Checkbox (Yes/No)" },
];

const CLEARABLE_PAGE_IDS = new Set<OfficeConfigurablePageId>([
  "files",
  "customers",
  "staffs",
  "products",
  "suppliers",
  "orders",
]);

export function isClearableFieldPageId(
  pageId: OfficeConfigurablePageId
): pageId is OfficeClearableFieldPageId {
  return CLEARABLE_PAGE_IDS.has(pageId);
}

/**
 * Compares `draftFields` against `baselineFields` by field `key` and returns every field whose
 * trimmed label changed.
 */
export function findRenamedFields(
  baselineFields: ReadonlyArray<Pick<OfficePageConfigDto["fields"][number], "key" | "label">>,
  draftFields: ReadonlyArray<Pick<OfficePageConfigDto["fields"][number], "key" | "label">>
): OfficeRenamedFieldSummary[] {
  const byKey = new Map(baselineFields.map((field) => [field.key, field.label.trim()]));
  const renamed: OfficeRenamedFieldSummary[] = [];
  for (const field of draftFields) {
    const oldLabel = byKey.get(field.key);
    if (oldLabel === undefined) continue;
    const newLabel = field.label.trim();
    if (oldLabel !== newLabel) {
      renamed.push({ key: field.key, oldLabel, newLabel });
    }
  }
  return renamed;
}

/**
 * Generates a unique sanitized field key that does not collide with `existingKeys`.
 */
export function buildUniqueFieldKey(
  rawKeyOrLabel: string,
  existingKeys: ReadonlyArray<string>,
  fallback = "custom_field"
): string {
  const sanitized = sanitizeFieldKey(rawKeyOrLabel, fallback);
  const baseKey = /^[a-zA-Z]/.test(sanitized) ? sanitized : `f_${sanitized}`;
  const used = new Set(existingKeys);
  if (!used.has(baseKey)) return baseKey;
  let suffix = 2;
  let candidate = `${baseKey}_${suffix}`;
  while (used.has(candidate)) {
    suffix += 1;
    candidate = `${baseKey}_${suffix}`;
  }
  return candidate;
}

/**
 * Splits a comma-separated option string into trimmed non-empty dropdown options.
 */
export function parseSelectOptions(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function getEffectiveWorkspace(
  workspace: OfficeConfigWorkspaceDto
): OfficeWorkspaceConfigDto {
  return workspace.draft ?? workspace.published;
}

export function getEffectiveFacility(
  workspace: OfficeConfigWorkspaceDto
): OfficeFacilityConfigDto {
  return workspace.facilityDraft ?? workspace.facility;
}

export function hasOverviewConfigChanges(
  draftWs: OfficeWorkspaceConfigDto,
  baselineWs: OfficeWorkspaceConfigDto,
  draftFacility: OfficeFacilityConfigDto,
  baselineFacility: OfficeFacilityConfigDto
): boolean {
  return (
    JSON.stringify(draftWs) !== JSON.stringify(baselineWs) ||
    JSON.stringify(draftFacility) !== JSON.stringify(baselineFacility)
  );
}

export function hasPageConfigChanges(
  draftPage: OfficePageConfigDto,
  baselinePage: OfficePageConfigDto
): boolean {
  return JSON.stringify(draftPage) !== JSON.stringify(baselinePage);
}

export function extractPageVisibilityMap(
  ws: OfficeWorkspaceConfigDto
): Partial<Record<OfficeConfigurablePageId, boolean>> {
  const map: Partial<Record<OfficeConfigurablePageId, boolean>> = {};
  (Object.keys(ws.pages) as OfficeConfigurablePageId[]).forEach((pageId) => {
    map[pageId] = ws.pages[pageId].enabled;
  });
  return map;
}
