import { SEED_IDS } from "./seed-ids";
import { terms } from "./terms";
export type OfficeOperatingMode = "ecommerce" | "standard";

export type OfficePageId =
  | "dashboard"
  | "customers"
  | "products"
  | "inventory"
  | "suppliers"
  | "orders"
  | "staffs"
  | "files"
  | "financials";

export type OfficeFieldType =
  | "text"
  | "number"
  | "email"
  | "tel"
  | "url"
  | "date"
  | "textarea"
  | "select"
  | "checkbox";

export interface OfficeFieldConfig {
  key: string;
  label: string;
  type: OfficeFieldType;
  placeholder?: string;
  options?: string[];
  required: boolean;
  showInTable: boolean;
  showInForm: boolean;
  showInDetails: boolean;
  isSystem?: boolean;
}

export interface OfficeWidgetConfig {
  id: string;
  label: string;
  description?: string;
  enabled: boolean;
}

export interface OfficePageConfig {
  id: OfficePageId;
  enabled: boolean;
  sidebarLabel: string;
  title: string;
  description: string;
  singularName: string;
  pluralName: string;
  defaultLayout?: "list" | "grid";
  pageSize?: number;
  defaultRangeDays?: 7 | 30 | 90;
  widgets: OfficeWidgetConfig[];
  fields: OfficeFieldConfig[];
  actions: Record<string, boolean>;
  lists: Record<string, string[]>;
}

export interface OfficeWorkspaceConfig {
  mode: OfficeOperatingMode;
  currencyCode: string;
  currencySymbol: string;
  pages: Record<OfficePageId, OfficePageConfig>;
}

export const OFFICE_CONFIG_VIEW_TO_PAGE_ID: Record<string, OfficePageId> = {
  "dashboard-config": "dashboard",
  "customers-config": "customers",
  "clients-config": "customers",
  "products-config": "products",
  "inventory-config": "inventory",
  "suppliers-config": "suppliers",
  "orders-config": "orders",
  "staffs-config": "staffs",
  "files-config": "files",
  "financials-config": "financials",
};

export const OFFICE_VIEW_TO_PAGE_ID: Record<string, OfficePageId> = {
  dashboard: "dashboard",
  overview: "dashboard",
  clients: "customers",
  products: "products",
  inventory: "inventory",
  suppliers: "suppliers",
  orders: "orders",
  staffs: "staffs",
  staff: "staffs",
  files: "files",
  financials: "financials",
};

export function createDefaultOfficeWorkspaceConfig(
  officeId: string,
  modeOverride?: OfficeOperatingMode
): OfficeWorkspaceConfig {
  const isDefaultEcom =
    modeOverride !== undefined ? modeOverride === "ecommerce" : officeId === SEED_IDS.office.chittagong;

  return {
    mode: isDefaultEcom ? "ecommerce" : "standard",
    currencyCode: "BDT",
    currencySymbol: "৳",
    pages: {
      dashboard: {
        id: "dashboard",
        enabled: true,
        sidebarLabel: "Dashboard",
        title: "Dashboard",
        description: isDefaultEcom ? "E-commerce snapshot" : `${terms.Office} operational overview`,
        singularName: "Metric",
        pluralName: "Metrics",
        defaultRangeDays: 30,
        widgets: [
          { id: "kpi_products", label: "Total products", enabled: true },
          { id: "kpi_stock", label: "Total stock", enabled: true },
          { id: "kpi_customers", label: "Total customers", enabled: true },
          { id: "kpi_orders", label: "Total orders", enabled: true },
          { id: "panel_sales", label: "Sales overview", description: "Revenue chart & comparison", enabled: true },
          { id: "panel_recent_orders", label: "Recent Orders", description: "Latest customer orders", enabled: true },
          { id: "panel_low_stock", label: "Low stock products", description: "At or below minimum stock level", enabled: true },
          { id: "panel_recent_updates", label: "Recent updates", description: "Latest inventory movements", enabled: true },
        ],
        fields: [],
        actions: {
          showDateRangeFilter: true,
          showViewAllLinks: true,
        },
        lists: {},
      },
      customers: {
        id: "customers",
        enabled: true,
        sidebarLabel: isDefaultEcom ? "Customers" : "Clients",
        title: isDefaultEcom ? "Customers" : "Clients",
        description: isDefaultEcom
          ? "Manage customer contacts and view order history."
          : `Manage client organizations and ${terms.office} contacts.`,
        singularName: isDefaultEcom ? "Customer" : "Client",
        pluralName: isDefaultEcom ? "Customers" : "Clients",
        widgets: [
          { id: "show_count", label: "Show total directory count", enabled: true },
        ],
        fields: [
          {
            key: "name",
            label: isDefaultEcom ? "Customer name" : "Client name",
            type: "text",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "email",
            label: "Email",
            type: "email",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
          },
          {
            key: "address",
            label: "Address",
            type: "textarea",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
          },
          {
            key: "phone",
            label: "Phone",
            type: "tel",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
          },
        ],
        actions: {
          add: true,
          view: true,
          edit: true,
          delete: true,
          showSearch: true,
        },
        lists: {},
      },
      products: {
        id: "products",
        enabled: true,
        sidebarLabel: "Products",
        title: "Products",
        description: "Manage product catalog, pricing, and stock thresholds.",
        singularName: "Product",
        pluralName: "Products",
        defaultLayout: "list",
        pageSize: 10,
        widgets: [],
        fields: [
          {
            key: "name",
            label: "Product",
            type: "text",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "category",
            label: "Category",
            type: "select",
            required: true,
            showInTable: false,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "sku",
            label: "SKU",
            type: "text",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "price",
            label: "Price",
            type: "number",
            required: true,
            showInTable: true,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "rating",
            label: "Rating",
            type: "text",
            required: false,
            showInTable: true,
            showInForm: false,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "minimum",
            label: "Low stock threshold",
            type: "number",
            required: true,
            showInTable: false,
            showInForm: true,
            showInDetails: false,
            isSystem: true,
          },
          {
            key: "stockStatus",
            label: "Stock status",
            type: "text",
            required: false,
            showInTable: true,
            showInForm: false,
            showInDetails: true,
            isSystem: true,
          },
          {
            key: "description",
            label: "Description",
            type: "textarea",
            required: true,
            showInTable: false,
            showInForm: true,
            showInDetails: true,
            isSystem: true,
          },
        ],
        actions: {
          add: true,
          view: true,
          edit: true,
          archive: true,
          restore: true,
          deletePermanent: true,
          showArchivedTab: true,
          showSearch: true,
          showFilters: true,
          showLayoutToggle: true,
        },
        lists: {
          categories: ["Food & Beverage", "Home & Lifestyle", "Office Supplies", "Other"],
        },
      },
      inventory: {
        id: "inventory",
        enabled: true,
        sidebarLabel: "Inventory",
        title: "Inventory",
        description: "Track stock levels, reservations, and stock movement history.",
        singularName: "Inventory Item",
        pluralName: "Inventory Items",
        defaultLayout: "list",
        widgets: [
          { id: "kpi_total_products", label: "Total products", enabled: true },
          { id: "kpi_on_hand", label: "Total on-hand stock", enabled: true },
          { id: "kpi_low_stock", label: "Low stock items", enabled: true },
          { id: "kpi_out_of_stock", label: "Out of stock items", enabled: true },
        ],
        fields: [
          { key: "name", label: "Product", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "sku", label: "SKU", type: "text", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "category", label: "Category", type: "select", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "stock", label: "On hand", type: "number", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "committed", label: "Committed", type: "number", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "available", label: "Available", type: "number", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "unavailable", label: "Unavailable", type: "number", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "incoming", label: "Incoming", type: "number", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "stockStatus", label: "Stock status", type: "text", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
        ],
        actions: {
          addStock: true,
          reduceStock: true,
          viewHistory: true,
          showStockTab: true,
          showHistoryTab: true,
          showSearch: true,
          showFilters: true,
          showLayoutToggle: true,
        },
        lists: {
          addReasons: [
            "New Purchase",
            "Customer Return (Restock)",
            "Opening Stock",
            "Stock Correction",
            "Transfer In",
            "Other",
          ],
          reduceReasons: [
            "Damaged",
            "Lost",
            "Expired",
            "Internal Use",
            "Manual Correction",
            "Supplier Return",
            "Other",
          ],
        },
      },
      suppliers: {
        id: "suppliers",
        enabled: true,
        sidebarLabel: "Suppliers",
        title: "Suppliers",
        description: "Manage suppliers and stock receipt relationships.",
        singularName: "Supplier",
        pluralName: "Suppliers",
        widgets: [
          { id: "kpi_total_suppliers", label: "Total suppliers", enabled: true },
          { id: "kpi_active_suppliers", label: "Active suppliers", enabled: true },
          { id: "kpi_inactive_suppliers", label: "Inactive suppliers", enabled: true },
          { id: "kpi_products_supplied", label: "Products supplied", enabled: true },
        ],
        fields: [
          { key: "name", label: "Supplier name", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "contactPerson", label: "Contact person", type: "text", required: false, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "email", label: "Email", type: "email", required: false, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "phone", label: "Phone", type: "tel", required: false, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "address", label: "Address", type: "textarea", required: false, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "website", label: "Company website", type: "url", required: false, showInTable: false, showInForm: true, showInDetails: true, isSystem: true },
          { key: "productsSupplied", label: "Products supplied", type: "number", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "status", label: "Status", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "notes", label: "Notes", type: "textarea", required: false, showInTable: false, showInForm: true, showInDetails: true, isSystem: true },
        ],
        actions: {
          add: true,
          view: true,
          edit: true,
          toggleStatus: true,
          delete: true,
          showSearch: true,
          showFilters: true,
        },
        lists: {
          statuses: ["Active", "Inactive"],
        },
      },
      orders: {
        id: "orders",
        enabled: true,
        sidebarLabel: "Orders",
        title: "Orders",
        description: "Review customer orders and update fulfillment status.",
        singularName: "Order",
        pluralName: "Orders",
        widgets: [
          { id: "show_order_count", label: "Show total order count", enabled: true },
        ],
        fields: [
          { key: "id", label: "Order", type: "text", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "customer", label: "Customer", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "date", label: "Date", type: "date", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "items", label: "Product & qty", type: "text", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "total", label: "Total", type: "number", required: true, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
          { key: "paymentStatus", label: "Payment", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "status", label: "Status", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "shippingMethod", label: "Shipping", type: "select", required: false, showInTable: false, showInForm: true, showInDetails: true, isSystem: true },
        ],
        actions: {
          add: true,
          view: true,
          updateStatus: true,
          showSearch: true,
          showStatusFilter: true,
        },
        lists: {
          orderStatuses: ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"],
          paymentStatuses: ["Paid", "Cash on delivery", "Payment due", "Refunded"],
          shippingMethods: ["Standard courier", "Express courier", "Store pickup"],
        },
      },
      staffs: {
        id: "staffs",
        enabled: true,
        sidebarLabel: "Staffs",
        title: "Staffs",
        description: `Manage ${terms.office} staff assignments, roles, and operational access.`,
        singularName: "Staff Member",
        pluralName: "Staffs",
        widgets: [
          { id: "kpi_total_staff", label: "Total staff", enabled: true },
          { id: "kpi_active_staff", label: "Active staff", enabled: true },
          { id: "kpi_departments", label: "Departments", enabled: true },
        ],
        fields: [
          { key: "name", label: "Staff name", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "email", label: "Email", type: "email", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "officeRole", label: "Office Role", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "status", label: "Status", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "assignedAt", label: "Assigned Date", type: "date", required: false, showInTable: true, showInForm: false, showInDetails: true, isSystem: true },
        ],
        actions: {
          add: true,
          editRole: true,
          remove: true,
          showSearch: true,
          showFilters: true,
        },
        lists: {
          roles: ["Office Manager", "Office Supervisor", "Office Staff"],
          statuses: ["Active", "On Leave", "Inactive"],
        },
      },
      files: {
        id: "files",
        enabled: true,
        sidebarLabel: "Files",
        title: "Files",
        description: `Manage ${terms.office} operational files, shipments, and service dossiers.`,
        singularName: "File",
        pluralName: "Files",
        widgets: [
          { id: "kpi_total_files", label: "Total files", enabled: true },
          { id: "kpi_active_files", label: "Active files", enabled: true },
        ],
        fields: [
          { key: "fileCode", label: "File Code", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "title", label: "Title", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "clientName", label: "Client", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "billingTerms", label: "Billing Terms", type: "text", required: false, showInTable: true, showInForm: true, showInDetails: true },
          { key: "status", label: "Status", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
        ],
        actions: {
          add: true,
          view: true,
          showSearch: true,
        },
        lists: {
          statuses: ["Active", "In Transit", "Completed", "Archived"],
        },
      },
      financials: {
        id: "financials",
        enabled: true,
        sidebarLabel: "Financials",
        title: "Financials",
        description: `Track ${terms.office} expenses, billing statements, and cost centers.`,
        singularName: "Financial Record",
        pluralName: "Financial Records",
        widgets: [
          { id: "kpi_total_budget", label: "Total recorded", enabled: true },
        ],
        fields: [
          { key: "reference", label: "Reference", type: "text", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "category", label: "Category", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "amount", label: "Amount", type: "number", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "date", label: "Date", type: "date", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
          { key: "status", label: "Status", type: "select", required: true, showInTable: true, showInForm: true, showInDetails: true, isSystem: true },
        ],
        actions: {
          add: true,
          delete: true,
          showSearch: true,
        },
        lists: {
          categories: ["Operations", "Logistics", "Port Charges", "Utilities", "Payroll", "Other"],
          statuses: ["Pending", "Approved", "Paid"],
        },
      },
    },
  };
}

export function resolveOfficeWorkspaceConfig(
  officeId: string,
  stored?: Partial<OfficeWorkspaceConfig> | null
): OfficeWorkspaceConfig {
  const modeOverride =
    stored?.mode === "ecommerce" || stored?.mode === "standard" ? stored.mode : undefined;
  const defaults = createDefaultOfficeWorkspaceConfig(officeId, modeOverride);
  if (!stored) return defaults;

  const mergedPages = { ...defaults.pages };
  const storedPages = stored.pages || {};
  (Object.keys(defaults.pages) as OfficePageId[]).forEach((pageId) => {
    const defPage = defaults.pages[pageId];
    const override = (storedPages as Partial<Record<OfficePageId, Partial<OfficePageConfig>>>)[pageId];
    if (!override) return;
    mergedPages[pageId] = {
      ...defPage,
      ...override,
      id: pageId,
      widgets: Array.isArray(override.widgets) ? override.widgets : defPage.widgets,
      fields: Array.isArray(override.fields) ? override.fields : defPage.fields,
      actions: { ...defPage.actions, ...(override.actions || {}) },
      lists: { ...defPage.lists, ...(override.lists || {}) },
    };
  });

  return {
    mode: stored.mode === "ecommerce" || stored.mode === "standard" ? stored.mode : defaults.mode,
    currencyCode: stored.currencyCode?.trim() || defaults.currencyCode,
    currencySymbol: stored.currencySymbol?.trim() || defaults.currencySymbol,
    pages: mergedPages,
  };
}

export function getOfficePageConfig(
  cfg: OfficeWorkspaceConfig,
  pageId: OfficePageId
): OfficePageConfig {
  return cfg.pages[pageId];
}

export function formatOfficeMoney(
  amount: number,
  cfg?: Pick<OfficeWorkspaceConfig, "currencySymbol" | "currencyCode">
): string {
  const symbol = cfg?.currencySymbol || "৳";
  const formatted = new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
  return `${symbol}${formatted}`;
}

export function sanitizeFieldKey(raw: string, fallback = "custom_field"): string {
  const cleaned = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}
