import type {
  AuditLogQuery,
  CommerceAnalyticsQuery,
  CustomFieldEntity,
  ExpenseTotalsQuery,
  LedgerStatementQuery,
  ListBalancesQuery,
  ListCustomersQuery,
  ListPaymentsQuery,
  ListEcommerceOrdersQuery,
  ListEcommerceProductsQuery,
  ListEcommerceReviewsQuery,
  ListEcommerceSuppliersQuery,
  ListExpensesQuery,
  ListFilesQuery,
  ListOfficeClientsQuery,
  ListOfficeFilesQuery,
  ListOfficeStaffsQuery,
  ListOrdersQuery,
  ListProductsQuery,
  ListRequisitionsQuery,
  ListWalletsQuery,
  ListEcommerceStockMovementsQuery,
  ListStockMovementsQuery,
  PaginationQuery,
  ProfileContextQuery,
  SubscriptionPlanListQuery,
} from "@/contracts";
import type { ListInvoicesQuery } from "@/contracts/qrew1/invoices";

/**
 * Every TanStack Query key in the app. Keys are arrays that start with the resource path,
 * so `invalidateQueries({ queryKey: queryKeys.platform.all })` refreshes all platform data.
 */
export const officeKeys = {
  all: (officeId: string) => ["offices", officeId] as const,
  summary: (tenantId: string, officeId: string) =>
    ["tenants", tenantId, "offices", officeId, "summary"] as const,
  config: {
    all: (officeId: string) => ["offices", officeId, "config"] as const,
    detail: (officeId: string) => ["offices", officeId, "config", "detail"] as const,
    workspace: (officeId: string) => ["offices", officeId, "config", "workspace"] as const,
    preview: (officeId: string) => ["offices", officeId, "config", "preview"] as const,
  },
  settings: {
    all: (officeId: string) => ["offices", officeId, "settings"] as const,
    detail: (officeId: string) => ["offices", officeId, "settings", "detail"] as const,
    commerce: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "commerce", "settings"] as const,
    delivery: (officeId: string) => ["offices", officeId, "settings", "delivery"] as const,
    payment: (officeId: string) => ["offices", officeId, "settings", "payment"] as const,
  },
  modules: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "modules"] as const,
    config: (tenantId: string, officeId: string, moduleKey: string) =>
      ["tenants", tenantId, "offices", officeId, "modules", moduleKey, "config"] as const,
    labels: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "labels"] as const,
  },
  roles: {
    all: (officeId: string) => ["offices", officeId, "roles"] as const,
    list: (officeId: string) => ["offices", officeId, "roles", "list"] as const,
    members: (officeId: string) => ["offices", officeId, "roles", "members"] as const,
    invitations: (officeId: string) => ["offices", officeId, "roles", "invitations"] as const,
  },
  invoiceTemplates: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates"] as const,
    list: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates", "list"] as const,
    detail: (tenantId: string, officeId: string, templateId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates", templateId] as const,
    versions: (tenantId: string, officeId: string, templateId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates", templateId, "versions"] as const,
    version: (tenantId: string, officeId: string, templateId: string, versionNo: number) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates", templateId, "versions", versionNo] as const,
    numberPreview: (tenantId: string, officeId: string, templateId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoice-templates", templateId, "numbering"] as const,
  },
  files: {
    all: (officeId: string) => ["offices", officeId, "files"] as const,
    list: (officeId: string, query: Partial<ListOfficeFilesQuery> = {}) =>
      ["offices", officeId, "files", "list", query] as const,
    detail: (officeId: string, fileId: string) =>
      ["offices", officeId, "files", "detail", fileId] as const,
  },
  opsFiles: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "files"] as const,
    list: (tenantId: string, officeId: string, query: Partial<ListFilesQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "files", "list", query] as const,
  },
  requisitions: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "requisitions"] as const,
    list: (tenantId: string, officeId: string, query: Partial<ListRequisitionsQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "requisitions", "list", query] as const,
  },
  expenseCategories: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "expense-categories"] as const,
    list: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "expense-categories", "list"] as const,
  },
  expenses: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "expenses"] as const,
    list: (tenantId: string, officeId: string, query: Partial<ListExpensesQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "expenses", "list", query] as const,
    totals: (tenantId: string, officeId: string, query: ExpenseTotalsQuery) =>
      ["tenants", tenantId, "offices", officeId, "expenses", "totals", query] as const,
  },
  expenseReceipts: {
    list: (tenantId: string, officeId: string, expenseId: string) =>
      ["tenants", tenantId, "offices", officeId, "expenses", "receipts", expenseId] as const,
  },
  wallets: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "wallets"] as const,
    list: (tenantId: string, officeId: string, query: Partial<ListWalletsQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "wallets", "list", query] as const,
    detail: (tenantId: string, officeId: string, walletId: string) =>
      ["tenants", tenantId, "offices", officeId, "wallets", "detail", walletId] as const,
    statement: (
      tenantId: string,
      officeId: string,
      walletId: string,
      query: Partial<PaginationQuery> = {}
    ) => ["tenants", tenantId, "offices", officeId, "wallets", walletId, "statement", query] as const,
  },
  clients: {
    all: (officeId: string) => ["offices", officeId, "clients"] as const,
    list: (officeId: string, query: Partial<ListOfficeClientsQuery> = {}) =>
      ["offices", officeId, "clients", "list", query] as const,
  },
  staffs: {
    all: (officeId: string) => ["offices", officeId, "staffs"] as const,
    list: (officeId: string, query: Partial<ListOfficeStaffsQuery> = {}) =>
      ["offices", officeId, "staffs", "list", query] as const,
  },
  ecommerce: {
    all: (officeId: string) => ["offices", officeId, "ecommerce"] as const,
    products: (officeId: string, query: Partial<ListEcommerceProductsQuery> = {}) =>
      ["offices", officeId, "ecommerce", "products", query] as const,
    stockMovements: (officeId: string, query: Partial<ListEcommerceStockMovementsQuery> = {}) =>
      ["offices", officeId, "ecommerce", "stock-movements", query] as const,
    orders: (officeId: string, query: Partial<ListEcommerceOrdersQuery> = {}) =>
      ["offices", officeId, "ecommerce", "orders", query] as const,
    reviews: (officeId: string, query: Partial<ListEcommerceReviewsQuery> = {}) =>
      ["offices", officeId, "ecommerce", "reviews", query] as const,
    suppliers: (officeId: string, query: Partial<ListEcommerceSuppliersQuery> = {}) =>
      ["offices", officeId, "ecommerce", "suppliers", query] as const,
  },
};

export const queryKeys = {
  auth: {
    all: ["auth"] as const,
    demoPresets: () => ["auth", "demo-presets"] as const,
    accessContext: () => ["auth", "access-context"] as const,
    tenantAccessContext: (tenantSlug: string) => ["auth", "t", tenantSlug, "access-context"] as const,
    tenantAccess: (tenantSlug: string) => ["auth", "t", tenantSlug, "me", "access"] as const,
    publicHost: (hostname: string) => ["auth", "public-host", hostname] as const,
    invitationPreview: (tenantSlug: string, token: string) =>
      ["auth", "t", tenantSlug, "invitations", "preview", token] as const,
  },
  account: {
    all: ["account"] as const,
    me: () => ["account", "me"] as const,
    access: () => ["account", "me", "access"] as const,
    tenants: {
      all: ["account", "tenants"] as const,
      list: () => ["account", "tenants", "list"] as const,
      auditLogs: (tenantId: string, query: Partial<AuditLogQuery> = {}) =>
        ["account", "tenants", tenantId, "audit-logs", query] as const,
    },
    portal: (tenantSlug: string) => ["account", "portal", tenantSlug] as const,
  },
  platform: {
    all: ["platform"] as const,
    summary: () => ["platform", "summary"] as const,
    tenants: {
      all: ["platform", "tenants"] as const,
      list: (query: Partial<PaginationQuery> = {}) => ["platform", "tenants", "list", query] as const,
      offices: (tenantId: string, query: Partial<PaginationQuery> = {}) =>
        ["platform", "tenants", tenantId, "offices", query] as const,
      modules: (tenantId: string) => ["platform", "tenants", tenantId, "modules"] as const,
      labels: (tenantId: string) => ["platform", "tenants", tenantId, "labels"] as const,
      domains: (tenantId: string) => ["platform", "tenants", tenantId, "domains"] as const,
      officeModules: (tenantId: string, officeId: string) =>
        ["platform", "tenants", tenantId, "offices", officeId, "modules"] as const,
      officeCurrency: (tenantId: string, officeId: string) =>
        ["platform", "tenants", tenantId, "offices", officeId, "currency"] as const,
      officeModuleConfig: (tenantId: string, officeId: string, moduleKey: string) =>
        ["platform", "tenants", tenantId, "offices", officeId, "modules", moduleKey, "config"] as const,
      officeFieldDefinitions: (tenantId: string, officeId: string, entity?: CustomFieldEntity) =>
        ["platform", "tenants", tenantId, "offices", officeId, "field-definitions", entity ?? "all"] as const,
    },
    subscriptionPlans: {
      all: ["platform", "subscription-plans"] as const,
      list: (query: SubscriptionPlanListQuery = {}) =>
        ["platform", "subscription-plans", "list", query] as const,
      tenants: (planId: string, query: SubscriptionPlanListQuery = {}) =>
        ["platform", "subscription-plans", planId, "tenants", query] as const,
    },
  },
  commerce: {
    all: (tenantId: string, officeId: string) => ["commerce", tenantId, officeId] as const,
    analytics: (
      tenantId: string,
      officeId: string,
      query: Partial<CommerceAnalyticsQuery> = {}
    ) => ["commerce", tenantId, officeId, "analytics", query] as const,
    fieldDefinitions: (tenantId: string, officeId: string, entity?: CustomFieldEntity) =>
      ["commerce", tenantId, officeId, "field-definitions", entity ?? "all"] as const,
    products: (tenantId: string, officeId: string, query: Partial<ListProductsQuery> = {}) =>
      ["commerce", tenantId, officeId, "products", "list", query] as const,
    productDetail: (tenantId: string, officeId: string, productId: string) =>
      ["commerce", tenantId, officeId, "products", "detail", productId] as const,
    /** Outside `all`, so refreshing commerce data never forgets that image storage is off. */
    imagesUnavailable: (tenantId: string, officeId: string) =>
      ["commerce-images-unavailable", tenantId, officeId] as const,
    customers: (tenantId: string, officeId: string, query: Partial<ListCustomersQuery> = {}) =>
      ["commerce", tenantId, officeId, "customers", "list", query] as const,
    customerDetail: (tenantId: string, officeId: string, customerId: string) =>
      ["commerce", tenantId, officeId, "customers", "detail", customerId] as const,
    stockMovements: (
      tenantId: string,
      officeId: string,
      query: Partial<ListStockMovementsQuery> = {}
    ) => ["commerce", tenantId, officeId, "stock", "movements", query] as const,
    lowStock: (tenantId: string, officeId: string, query: Partial<PaginationQuery> = {}) =>
      ["commerce", tenantId, officeId, "stock", "low", query] as const,
    orders: (tenantId: string, officeId: string, query: Partial<ListOrdersQuery> = {}) =>
      ["commerce", tenantId, officeId, "orders", "list", query] as const,
    orderDetail: (tenantId: string, officeId: string, orderId: string) =>
      ["commerce", tenantId, officeId, "orders", "detail", orderId] as const,
  },
  opsFiles: {
    all: (tenantId: string, officeId: string) => ["ops-files", tenantId, officeId] as const,
    list: (tenantId: string, officeId: string, query: Record<string, unknown> = {}) =>
      ["ops-files", tenantId, officeId, "list", query] as const,
    detail: (tenantId: string, officeId: string, fileId: string) =>
      ["ops-files", tenantId, officeId, "detail", fileId] as const,
    history: (tenantId: string, officeId: string, fileId: string) =>
      ["ops-files", tenantId, officeId, "history", fileId] as const,
    workflow: (tenantId: string, officeId: string) =>
      ["ops-files", tenantId, officeId, "workflow"] as const,
  },
  office: officeKeys,
  offices: {
    workflows: (officeId: string) => ["offices", officeId, "workflows"] as const,
  },
  superAdmin: {
    all: ["super-admin"] as const,
    platformAccess: {
      all: ["super-admin", "platform-access"] as const,
      users: () => ["super-admin", "platform-access", "users"] as const,
      roles: () => ["super-admin", "platform-access", "roles"] as const,
    },
    platformSettings: {
      all: ["super-admin", "platform-settings"] as const,
      detail: () => ["super-admin", "platform-settings", "detail"] as const,
    },
    themePackages: {
      all: ["super-admin", "theme-packages"] as const,
      detail: (tenantId: string) => ["super-admin", "theme-packages", tenantId] as const,
    },
  },
  permissionCatalog: {
    all: ["permission-catalog"] as const,
  },
  member: {
    all: ["member"] as const,
    byUser: (userId: string) => ["member", userId] as const,
    workspace: (userId: string) => ["member", userId, "workspace"] as const,
    tasks: (userId: string) => ["member", userId, "tasks"] as const,
    activities: (userId: string) => ["member", userId, "activities"] as const,
  },
  landing: {
    all: ["landing"] as const,
    platform: () => ["landing", "platform"] as const,
    tenant: (tenantSlug: string) => ["landing", "tenants", tenantSlug] as const,
  },
  profile: {
    all: ["profile"] as const,
    detail: (ctx: ProfileContextQuery = {}) => ["profile", "detail", ctx] as const,
    appearance: (ctx: ProfileContextQuery = {}) => ["profile", "appearance", ctx] as const,
    backupCodes: (ctx: ProfileContextQuery = {}) => ["profile", "backup-codes", ctx] as const,
  },
  tenant: {
    all: (tenantId: string) => ["tenants", tenantId] as const,
    summary: (tenantId: string) => ["tenants", tenantId, "summary"] as const,
    offices: {
      all: (tenantId: string) => ["tenants", tenantId, "offices"] as const,
      list: (tenantId: string) => ["tenants", tenantId, "offices", "list"] as const,
      mine: (tenantId: string) => ["tenants", tenantId, "offices", "mine"] as const,
      assignableRoles: (tenantId: string, officeId: string) =>
        ["tenants", tenantId, "offices", officeId, "assignable-roles"] as const,
    },
    members: {
      all: (tenantId: string) => ["tenants", tenantId, "members"] as const,
      list: (tenantId: string) => ["tenants", tenantId, "members", "list"] as const,
    },
    invitations: {
      all: (tenantId: string) => ["tenants", tenantId, "invitations"] as const,
      list: (tenantId: string) => ["tenants", tenantId, "invitations", "list"] as const,
    },
    roles: {
      all: (tenantId: string) => ["tenants", tenantId, "roles"] as const,
      list: (tenantId: string) => ["tenants", tenantId, "roles", "list"] as const,
    },
    settings: {
      all: (tenantId: string) => ["tenants", tenantId, "settings"] as const,
      detail: (tenantId: string) => ["tenants", tenantId, "settings", "detail"] as const,
    },
    labels: (tenantId: string) => ["tenants", tenantId, "labels"] as const,
  },
  invoices: {
    lists: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "list"] as const,
    list: (tenantId: string, officeId: string, query: Partial<ListInvoicesQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "list", query] as const,
    detail: (tenantId: string, officeId: string, invoiceId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "detail", invoiceId] as const,
    upgrade: (tenantId: string, officeId: string, invoiceId: string, lockVersion: number) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "upgrade", invoiceId, lockVersion] as const,
    revisions: (tenantId: string, officeId: string, invoiceId: string) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "revisions", invoiceId] as const,
    revision: (tenantId: string, officeId: string, invoiceId: string, revisionNo: number) =>
      ["tenants", tenantId, "offices", officeId, "invoices", "revisions", invoiceId, revisionNo] as const,
  },
  finances: {
    all: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "finances"] as const,
    summary: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "finances", "summary"] as const,
    balances: (tenantId: string, officeId: string, query: Partial<ListBalancesQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "finances", "balances", query] as const,
    ledger: (
      tenantId: string,
      officeId: string,
      clientId: string,
      query: Partial<LedgerStatementQuery> = {}
    ) =>
      ["tenants", tenantId, "offices", officeId, "finances", "clients", clientId, "ledger", query] as const,
    payments: (tenantId: string, officeId: string, query: Partial<ListPaymentsQuery> = {}) =>
      ["tenants", tenantId, "offices", officeId, "finances", "payments", query] as const,
    paymentMethods: (tenantId: string, officeId: string) =>
      ["tenants", tenantId, "offices", officeId, "finances", "payment-methods"] as const,
  },
};
