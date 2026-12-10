import {
  OFFICE_PERMISSION_KEYS,
  PERMISSION_CATALOG_VERSION,
  type PermissionAccessType,
  type PermissionCatalogCategoryDto,
  type PermissionCatalogDto,
  type PermissionCatalogItemDto,
  type PermissionCatalogScopeDto,
  type PermissionScopeId,
} from "@/contracts";

export const PERMISSION_CATALOG_UPDATED_AT = "2026-12-09T00:00:00.000Z";

type RawPermTuple = readonly [
  key: string,
  title: string,
  scope: string,
  type: PermissionAccessType,
  description: string,
  legacyKeys?: readonly string[],
  planFeature?: string | null,
];

function slugifyCategory(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function deriveResourceAndAction(key: string): { resource: string; action: string } {
  const parts = key.split(":");
  if (parts.length >= 4 && parts[1] === "files" && parts[2] === "stage") {
    return { resource: "files", action: parts.slice(2).join(":") };
  }
  const action = parts[parts.length - 1] ?? key;
  const resource = parts.slice(1, -1).join(":") || parts[0] || key;
  return { resource, action };
}

function buildCategory(
  scopeLevel: PermissionScopeId,
  category: string,
  rows: readonly RawPermTuple[]
): PermissionCatalogCategoryDto {
  const permissions: PermissionCatalogItemDto[] = rows.map(
    ([key, title, scope, type, description, legacyKeys = [], planFeature = null]) => {
      const { resource, action } = deriveResourceAndAction(key);
      return {
        key,
        resource,
        action,
        scopeLevel,
        category,
        title,
        scope,
        type,
        description,
        sensitive: key.endsWith("_sensitive"),
        planFeature,
        legacyKeys: [...legacyKeys],
      };
    }
  );
  return { name: category, slug: slugifyCategory(category), permissions };
}

const PLATFORM_SCOPE: PermissionCatalogScopeDto = {
  id: "platform",
  name: "Platform Permissions",
  scopeLabel: "Platform Scope",
  description:
    "Root-level platform governance, multi-tenant provisioning, and platform security baselines — Super Admin only",
  categories: [
    buildCategory("platform", "Tenants Management", [
      ["platform:tenants:read", "View Tenant Directory", "Platform Directory", "read", "Access root-level tenant directory, organization profiles, and active status.", ["tenant:view"]],
      ["platform:tenants:read_details", "View Tenant Details", "Tenant Configuration", "read", "Inspect technical contacts, plan quotas, custom domain mappings, and branch counts.", ["tenant:view_details"]],
      ["platform:tenants:read_sensitive", "View Sensitive Tenant Data", "Security Audit", "read", "Inspect root API tokens, cryptographic master secrets, and contract terms.", ["tenant:view_sensitive"]],
      ["platform:tenants:read_archived", "View Archived Tenants", "Lifecycle Records", "read", "Browse archived and decommissioned tenant organizations and historical records.", ["tenant:view_archived"]],
      ["platform:tenants:create", "Provision Tenant Workspace", "Multi-Tenant Root", "write", "Provision new isolated tenant organizations and initialize root data partitions.", ["tenant:create"]],
      ["platform:tenants:manage", "Modify Organization Settings", "Tenant Settings", "write", "Update legal company details, domain mappings, technical contacts, and tiers.", ["tenant:edit"]],
      ["platform:tenants:suspend", "Suspend Organization Access", "Security Lockdown", "danger", "Temporarily freeze all login sessions, staff access, and API credentials.", ["tenant:suspend"]],
      ["platform:tenants:delete", "Destroy Tenant Organization", "Irreversible Cascade", "danger", "Permanently purge organization tenant instance, cascading across records.", ["tenant:delete"]],
    ]),
    buildCategory("platform", "Offices Provisioning", [
      ["platform:offices:read", "View Branch Directory", "Branch Hierarchy", "read", "Browse all operational branch offices, hub facilities, and regional codes.", ["office:view"]],
      ["platform:offices:read_details", "View Office Details", "Branch Operations", "read", "Inspect departmental structures, shift schedules, and localized timezone rules.", ["office:view_details"]],
      ["platform:offices:read_sensitive", "View Sensitive Office Data", "Branch Security", "read", "Access restricted branch financial balances, petty cash requisitions, and contracts.", ["office:view_sensitive"]],
      ["platform:offices:read_archived", "View Archived Offices", "Facility History", "read", "Review decommissioned branch facilities and historical operations logs.", ["office:view_archived"]],
      ["platform:offices:create", "Open Branch Office", "Branch Expansion", "write", "Establish new operational branch offices or port facilities under verified tenants.", ["office:create"]],
      ["platform:offices:manage", "Configure Office Hub", "Branch Management", "write", "Update branch settings, departmental allocations, and local operating codes.", ["office:edit"]],
      ["platform:offices:delete", "Decommission Branch Office", "Branch Cascade", "danger", "Dismantle an office facility, revoking local operational access and reassigning staff.", ["office:delete"]],
    ]),
    buildCategory("platform", "Platform Governance & Access", [
      ["platform:telemetry:read", "View Platform Telemetry", "Platform Operations", "read", "Access platform uptime metrics, microservice telemetry, and server health logs.", ["platform:view"]],
      ["platform:telemetry:read_details", "View Platform System Specs", "Infrastructure Audit", "read", "View detailed server topologies, database cluster status, and load balancer statistics.", ["platform:view_details"]],
      ["platform:telemetry:read_sensitive", "View Root Secrets & Vault", "Root Security", "read", "Access master TLS certificates, vault secrets, and private signing keys.", ["platform:view_sensitive"]],
      ["platform:telemetry:read_archived", "View Platform Snapshots", "Deployment History", "read", "Inspect historical system deployments, version migrations, and disaster recovery archives.", ["platform:view_archived"]],
      ["platform:access:read", "View Platform Administrators", "Access Directory", "read", "Inspect platform administrator accounts, assigned roles, and MFA status."],
      ["platform:permissions:read", "Inspect Permission Catalog", "Authorization Governance", "read", "Browse canonical permission definitions, scope levels, and risk tags."],
      ["platform:access:manage", "Root Platform Administration", "Root Authority", "write", "Full administrative sovereignty to configure platform policies and administrator roles.", ["platform:manage"]],
      ["platform:system:reset", "Emergency System Flush", "Emergency Protocol", "danger", "Force system-wide session termination, token invalidation, and emergency lockdown.", ["platform:reset"]],
    ]),
    buildCategory("platform", "Audit & Compliance", [
      ["platform:audit:read", "View Audit Logs", "Security Compliance", "read", "Inspect chronological, tamper-evident audit events and actor IP addresses.", ["audit:view"]],
      ["platform:audit:read_details", "View Audit Diff Payloads", "Forensic Audit", "read", "Inspect before-and-after state mutation diffs, headers, and request parameters.", ["audit:view_details"]],
      ["platform:audit:read_sensitive", "View Forensic Privileges", "Privileged Audit", "read", "Inspect elevated session actions, root actor escalations, and security alerts.", ["audit:view_sensitive"]],
      ["platform:audit:read_archived", "View Cold Audit Archives", "Statutory Retention", "read", "Access sealed cryptographic archives stored for legal compliance and regulators.", ["audit:view_archived"]],
      ["platform:audit:export", "Export Audit Archives", "Regulatory Export", "write", "Generate cryptographically verified compliance logs and signed audit archives.", ["audit:export"]],
      ["platform:audit:purge", "Purge Expired Audit Logs", "Retention Policy", "danger", "Permanently purge non-statutory audit logs older than standard retention windows.", ["audit:purge"]],
    ]),
    buildCategory("platform", "Support Access", [
      ["platform:support:read", "View Support Tickets", "Support Operations", "read", "Browse incoming tenant support requests, ticket summaries, and status logs.", ["support:view"]],
      ["platform:support:read_details", "View Support Session Details", "Elevation Context", "read", "Inspect support session parameters, requested scopes, and issue descriptions.", ["support:view_details"]],
      ["platform:support:read_sensitive", "View Diagnostic Traces", "Diagnostic Sandbox", "read", "Access diagnostic traces and error payloads collected during active support.", ["support:view_sensitive"]],
      ["platform:support:read_archived", "View Closed Support Sessions", "Support History", "read", "Review past support interventions, recorded justifications, and resolution notes.", ["support:view_archived"]],
      ["platform:support:request", "Request Support Session", "Impersonation Gateway", "write", "Request time-boxed elevation to inspect tenant issues with mandatory justification.", ["support:request"]],
      ["platform:support:revoke", "Sever Active Support", "Immediate Lockdown", "danger", "Immediately terminate ongoing platform support sessions and invalidate elevation tokens.", ["support:revoke"]],
    ]),
    buildCategory("platform", "Blueprints & Templates", [
      ["platform:blueprints:read", "View Blueprint Catalog", "Template Library", "read", "Browse prebuilt organizational blueprints, workflow templates, and permission bundles.", ["catalog:view"]],
      ["platform:blueprints:read_details", "View Blueprint Schemas", "Schema Inspector", "read", "Inspect JSON schema definitions, workflow transition rules, and default entities.", ["catalog:view_details"]],
      ["platform:blueprints:read_sensitive", "View Proprietary Blueprints", "IP Protection", "read", "Access proprietary organizational architectures and monetization rule graphs.", ["catalog:view_sensitive"]],
      ["platform:blueprints:read_archived", "View Deprecated Blueprints", "Template Archive", "read", "Browse deprecated and superseded template blueprints and migration notes.", ["catalog:view_archived"]],
      ["platform:blueprints:create", "Create Blueprint Template", "Template Authoring", "write", "Author and publish reusable organizational blueprint templates platform-wide.", ["catalog:create"]],
      ["platform:blueprints:manage", "Modify Blueprint Schema", "Template Maintenance", "write", "Update blueprint stage sequences, form validations, and default field definitions.", ["catalog:edit"]],
      ["platform:blueprints:delete", "Delete Blueprint Template", "Template Removal", "danger", "Remove unused blueprint templates from the platform catalog.", ["catalog:delete"]],
    ]),
    buildCategory("platform", "Entitlements, Plans & Themes", [
      ["platform:plans:read", "View Plan Entitlements", "Plan Quotas", "read", "Inspect subscription plans, feature flags, operational capacity quotas, and tenant allocations.", ["entitlement:view"]],
      ["platform:entitlements:read_details", "View Quota Consumption", "Telemetry Metering", "read", "Inspect real-time API call counts, storage bytes, and active user limits against plans.", ["entitlement:view_details"]],
      ["platform:entitlements:read_sensitive", "View Custom Overrides", "Contract Pricing", "read", "View custom negotiated feature overrides, pricing arrangements, and SLA tiers.", ["entitlement:view_sensitive"]],
      ["platform:entitlements:read_archived", "View Expired Entitlements", "Quota History", "read", "Review historical quota expansions and expired promotional feature flags.", ["entitlement:view_archived"]],
      ["platform:plans:manage", "Override Feature Entitlements", "Quota Authority", "write", "Create or modify subscription plans, feature overrides, and resource limits.", ["entitlement:manage"]],
      ["platform:themes:manage", "Manage Tenant Theme Packages", "Deliverable Branding", "write", "Assemble per-tenant Theme Packages, preset bundles, and appearance feature gates."],
      ["platform:entitlements:revoke", "Revoke Quota Elevation", "Quota Reset", "danger", "Revoke custom entitlement grants and return tenant to base subscription limits.", ["entitlement:revoke"]],
    ]),
    buildCategory("platform", "Platform Security", [
      ["platform:settings:read", "View Security Baselines", "Platform Policy", "read", "View global security standards, MFA mandates, and password complexity rules.", ["settings:view"]],
      ["platform:settings:read_details", "View Auth Configurations", "Identity Provider", "read", "Inspect OAuth2 client IDs, SAML 2.0 endpoints, and session timeout thresholds.", ["settings:view_details"]],
      ["platform:settings:read_sensitive", "View Encryption Keys & Secrets", "Vault Management", "read", "Inspect SSO client secrets, webhook signature keys, and database encryption salts.", ["settings:view_sensitive"]],
      ["platform:settings:read_archived", "View Deprecated Policies", "Policy Archive", "read", "Review retired cryptographic policies, cipher suites, and past security baselines.", ["settings:view_archived"]],
      ["platform:settings:manage", "Govern Platform Security", "Root Governance", "write", "Reconfigure root authentication thresholds, session TTLs, and TLS standards.", ["settings:manage"]],
      ["platform:settings:reset", "Reset Security Defaults", "Policy Reset", "danger", "Reset platform security configuration to default hardened baselines.", ["settings:reset"]],
    ]),
  ],
};

const TENANT_SCOPE: PermissionCatalogScopeDto = {
  id: "tenant",
  name: "Tenant Permissions",
  scopeLabel: "Tenant Scope",
  description:
    "Organization-level administration, billing, branch networks, member pools, and custom RBAC policies",
  categories: [
    buildCategory("tenant", "Organization & Billing", [
      ["tenant:organization:read", "View Organization Profile", "Organization Identity", "read", "View company details, registered trade names, and primary operational contacts.", ["org:view"]],
      ["tenant:organization:read_details", "View Company Details", "Legal Registration", "read", "Inspect tax IDs, registered headquarters address, currency, and fiscal year settings.", ["org:view_details"]],
      ["tenant:billing:read_sensitive", "View Billing & Bank Details", "Financial Security", "read", "View credit card details, ACH accounts, payment gateways, and invoice statements.", ["org:view_sensitive"]],
      ["tenant:billing:read_archived", "View Archived Invoices", "Billing Archives", "read", "Browse archived tax invoices, payment receipts, and closed subscription cycles.", ["org:view_archived"]],
      ["tenant:organization:manage", "Update Organization Profile", "Organization Settings", "write", "Modify legal business identity, corporate logo, locale, and default preferences.", ["org:edit_profile"]],
      ["tenant:billing:manage", "Manage Subscriptions & Billing", "Organization Owner", "write", "Manage subscription tiers, payment gateways, and quota expansions (Owner only).", ["org:manage_billing"]],
      ["tenant:billing:cancel_subscription", "Cancel Organization Subscription", "Subscription Cancellation", "danger", "Cancel active paid organization subscription at end of billing cycle.", ["org:cancel_subscription"]],
    ]),
    buildCategory("tenant", "Branch Management", [
      ["tenant:branches:read", "View Branch Network", "Multi-Branch Directory", "read", "Access central list of all regional branch offices, operational codes, and statuses.", ["branch:view"]],
      ["tenant:branches:read_details", "View Branch Specifications", "Branch Operations", "read", "Inspect branch manager contacts, local operating hours, and service departments.", ["branch:view_details"]],
      ["tenant:branches:read_sensitive", "View Branch Financials", "Confidential Performance", "read", "View branch profit/loss statements, lease contracts, and local operational margins.", ["branch:view_sensitive"]],
      ["tenant:branches:read_archived", "View Archived Branches", "Branch Archives", "read", "Inspect decommissioned or merged regional branch offices and historical ledgers.", ["branch:view_archived"]],
      ["tenant:branches:create", "Commission New Branch", "Branch Expansion", "write", "Allocate and launch a new branch workspace with initial departmental structure.", ["branch:create"]],
      ["tenant:branches:manage", "Configure Branch Structure", "Branch Management", "write", "Reassign branch managers, operating hours, and localized service profiles.", ["branch:edit"]],
      ["tenant:branches:archive", "Archive Inactive Branch", "Branch Lifecycle", "danger", "Safely suspend branch activity, lock active transactions, and preserve records.", ["branch:archive"]],
      ["tenant:branches:delete", "Delete Empty Branch", "Branch Decommission", "danger", "Permanently remove an empty decommissioned branch office from the network.", ["branch:delete"]],
    ]),
    buildCategory("tenant", "Member Pool & Staffing", [
      ["tenant:staff:read", "Browse Member Pool", "Global Directory", "read", "View organization-wide staff registry, multi-office assignments, and account statuses.", ["tenant_staff:view"]],
      ["tenant:staff:read_details", "View Member Details", "Employee Records", "read", "View employee designations, linked departmental squads, and contract types.", ["tenant_staff:view_details"]],
      ["tenant:staff:read_sensitive", "View Member Sensitive Data", "HR Confidential", "read", "View employee compensation tiers, personal identification documents, and background checks.", ["tenant_staff:view_sensitive"]],
      ["tenant:staff:read_archived", "View Offboarded Members", "Staff Archives", "read", "Browse archived records of former employees, contractors, and offboarded staff.", ["tenant_staff:view_archived"]],
      ["tenant:staff:invite", "Invite Members to Pool", "Onboarding Gateway", "write", "Dispatch organization onboarding invitations and assign initial workspace licenses.", ["tenant_staff:invite"]],
      ["tenant:staff:assign_office", "Transfer Staff Across Offices", "Workforce Allocation", "write", "Deploy staff members to specific branch offices or multi-branch floating squads.", ["tenant_staff:assign_office"]],
      ["tenant:staff:suspend", "Suspend Member Access", "Account Governance", "danger", "Temporarily deactivate a user account across all tenant branch workspaces.", ["tenant_staff:suspend"]],
      ["tenant:staff:revoke", "Revoke Tenant Membership", "Offboarding Cascade", "danger", "Permanently remove a staff member from the organization and reclaim allocated seats.", ["tenant_staff:revoke"]],
    ]),
    buildCategory("tenant", "Roles & PBAC Builder", [
      ["tenant:roles:read", "Inspect Role Registry", "Access Governance", "read", "View prebuilt system roles, custom role definitions, and assigned permissions.", ["role:view"]],
      ["tenant:roles:read_details", "View Role Details & Grants", "Permission Inspector", "read", "Inspect exact granular permission grant keys, inheritance, and assigned user counts.", ["role:view_details"]],
      ["tenant:roles:read_sensitive", "View Privileged Roles", "Elevated RBAC", "read", "View custom roles with elevated administrative or financial approval privileges.", ["role:view_sensitive"]],
      ["tenant:roles:read_archived", "View Archived Roles", "Role Archives", "read", "Review deprecated and decommissioned custom roles and historical assignments.", ["role:view_archived"]],
      ["tenant:roles:create", "Create Custom RBAC Role", "Policy Authoring", "write", "Construct custom organizational roles with bespoke granular permission assignments.", ["role:create"], "Custom RBAC Role Matrix Builder"],
      ["tenant:roles:edit", "Modify Role Entitlements", "Policy Enforcement", "write", "Alter existing role titles, descriptions, and dynamic permission grant sets.", ["role:edit"], "Custom RBAC Role Matrix Builder"],
      ["tenant:roles:manage", "Manage Custom Roles", "Full RBAC Authority", "write", "Full administrative management of custom roles across the organization.", ["role:manage"], "Custom RBAC Role Matrix Builder"],
      ["tenant:roles:delete", "Delete Custom Role", "Role Decommission", "danger", "Permanently delete unassigned custom roles from the organizational security registry.", ["role:delete"], "Custom RBAC Role Matrix Builder"],
    ]),
    buildCategory("tenant", "Workspace Policies & Audit", [
      ["tenant:workspace:read", "View Workspace Overview", "Workspace Baselines", "read", "View workspace settings, default configurations, and organization-wide rules.", ["workspace:view"]],
      ["tenant:workspace:read_details", "View Workspace Defaults", "Operational Defaults", "read", "Inspect default numbering formats, fiscal year calendars, and localized formatting.", ["workspace:view_details"]],
      ["tenant:workspace:read_sensitive", "View Security Rules & IP Filters", "Security Baseline", "read", "View IP allowlists, SSO enforcement rules, and multi-factor authentication mandates.", ["workspace:view_sensitive"]],
      ["tenant:workspace:read_archived", "View Policy Change Logs", "Compliance Archives", "read", "Inspect historical snapshots of policy modifications, approvals, and previous schemas.", ["workspace:view_archived"]],
      ["tenant:audit:read", "Read Tenant Audit Events", "Security Compliance", "read", "Read tenant-scoped audit trail events and actor activity history.", ["shared.audit.event.read"]],
      ["tenant:workspace:manage_settings", "Enforce Workspace Policies", "Governance Rules", "write", "Configure password rotation, IP allowlisting, session timeouts, and MFA enforcement.", ["workspace:manage_settings"]],
      ["tenant:workspace:manage_fields", "Manage Global Custom Fields", "Schema Extensions", "write", "Define tenant-wide custom fields for clients, files, and project tracking.", ["workspace:manage_fields"]],
      ["tenant:workspace:delete_field", "Delete Custom Field", "Schema Decommission", "danger", "Permanently remove custom field definitions and purge stored values.", ["workspace:delete_field"]],
    ]),
  ],
};

const OFFICE_SCOPE: PermissionCatalogScopeDto = {
  id: "office",
  name: "Office Permissions",
  scopeLabel: "Office Scope",
  description:
    "Local branch-level operational permissions — staff rosters, clients CRM, case files, financials, configuration, and e-commerce",
  categories: [
    buildCategory("office", "Clients & Parties", [
      [OFFICE_PERMISSION_KEYS.clientsRead, "View Client Directory", "CRM Directory", "read", "View client list and basic organizational contact profiles.", ["client:view"]],
      ["office:clients:read_details", "View Client Details", "CRM Profile", "read", "View detailed non-sensitive client fields, billing addresses, and linked projects.", ["client:view_details"]],
      ["office:clients:read_sensitive", "View Sensitive Client Fields", "Confidential CRM", "read", "View private client financial data, banking information, and compliance contracts.", ["client:view_sensitive"]],
      ["office:clients:read_archived", "View Archived Clients", "CRM Archives", "read", "View archived and inactive client profiles and historical audit records.", ["client:view_archived"]],
      [OFFICE_PERMISSION_KEYS.clientsManage, "Register & Update Clients", "Client Intake & CRM", "write", "Create client accounts, onboard contacts, and update client details.", ["client:create", "client:edit"]],
      ["office:clients:restore", "Restore Archived Client", "CRM Restoration", "write", "Reactivate archived client accounts and restore operational associations.", ["client:restore"]],
      [OFFICE_PERMISSION_KEYS.clientsArchive, "Archive Client Account", "Record Retention", "danger", "Soft-delete / archive client profiles while safeguarding linked file audit trails.", ["client:archive"]],
      ["office:clients:delete", "Delete Client Record", "Irreversible Deletion", "danger", "Permanently delete client profiles and purge unlinked contact data.", ["client:delete"]],
    ]),
    buildCategory("office", "Operational Files & Projects", [
      [OFFICE_PERMISSION_KEYS.filesRead, "View Operational Files", "File Registry", "read", "View operational files, case dockets, vessel consignments, and project records.", ["file:view"]],
      ["office:files:read_details", "View File Details", "Docket Inspection", "read", "View detailed non-sensitive file fields, milestones, cargo items, and schedules.", ["file:view_details"]],
      ["office:files:read_sensitive", "View Sensitive File Fields", "File Security", "read", "View confidential cargo manifests, high-value contracts, and proprietary dockets.", ["file:view_sensitive"]],
      ["office:files:read_archived", "View Archived Files", "File Archives", "read", "View archived and completed operational files, past projects, and sealed dockets.", ["file:view_archived"]],
      [OFFICE_PERMISSION_KEYS.filesManage, "Open & Edit Operational Files", "Case Management", "write", "Create operational files, assign reference codes, link clients, and edit details.", ["file:create", "file:edit"]],
      [OFFICE_PERMISSION_KEYS.filesStageAdvance, "Advance Workflow Status", "Process Pipeline", "write", "Advance a file from one workflow status to another across pipeline gates.", ["file:advance_status"]],
      ["office:files:restore", "Restore Archived File", "Docket Restoration", "write", "Restore archived operational files back to active operational tracking.", ["file:restore"]],
      [OFFICE_PERMISSION_KEYS.filesArchive, "Archive Operational File", "Docket Archival", "danger", "Soft-delete / archive operational files upon job completion or client settlement.", ["file:archive"]],
      ["office:files:delete", "Delete Operational File", "Irreversible Removal", "danger", "Permanently delete operational files and all associated file records.", ["file:delete"]],
    ]),
    buildCategory("office", "Staff & Rosters", [
      [OFFICE_PERMISSION_KEYS.staffsRead, "View Staff Directory", "Local Personnel", "read", "View staff directory, local branch member profiles, and active shift rosters.", ["staff:view"]],
      ["office:staffs:read_details", "View Staff Details", "HR Overview", "read", "View detailed non-sensitive staff profile fields, skills, and emergency contacts.", ["staff:view_details"]],
      ["office:staffs:read_sensitive", "View Sensitive Staff Data", "HR Confidential", "read", "View sensitive employee records, salary tiers, compensation, and ID scans.", ["staff:view_sensitive"]],
      ["office:staffs:read_archived", "View Archived Staff", "Staff Archives", "read", "View offboarded or transferred branch staff members and historical records.", ["staff:view_archived"]],
      ["office:staffs:invite", "Invite Office Staff", "Local Onboarding", "write", "Send email invitations and manage pending onboarding invites for branch.", ["staff:invite"]],
      [OFFICE_PERMISSION_KEYS.staffsManage, "Provision & Manage Staff", "Staff Administration", "write", "Provision staff accounts and update branch staff availability or profile fields.", ["staff:create"]],
      ["office:staffs:edit_role", "Change Member Office Role", "Operational Authority", "write", "Elevate or adjust another member's operational role in the local branch office.", ["staff:edit_role"]],
      ["office:staffs:revoke", "Revoke Office Access", "Branch Offboarding", "danger", "Revoke access and remove staff from workspace, terminating active credentials.", ["staff:revoke"]],
    ]),
    buildCategory("office", "Financials & Wallets", [
      [OFFICE_PERMISSION_KEYS.expensesRead, "View Expenses & Ledgers", "Cash Tracking", "read", "View expense histories, receipts, and operational ledger logs.", ["finance:view"]],
      ["office:expenses:read_details", "View Expense Details", "Expense Audit", "read", "View itemized breakdown of file expenses, vendor receipts, and tax calculations.", ["finance:view_details"]],
      [OFFICE_PERMISSION_KEYS.requisitionsRead, "View Fund Requisitions", "Requisition Ledger", "read", "Inspect pending, approved, disbursed, and rejected cash requisitions."],
      [OFFICE_PERMISSION_KEYS.walletsRead, "View Staff Wallets", "Wallet Balances", "read", "View staff petty cash wallets, live balances, disbursements, and audit trails.", ["finance:view_sensitive"]],
      ["office:financials:read_archived", "View Closed Fiscal Archives", "Financial Archives", "read", "View closed fiscal period expenditure ledgers and sealed audit logs.", ["finance:view_archived"]],
      [OFFICE_PERMISSION_KEYS.expensesCreate, "Record File Expense", "Expense Entry", "write", "Record operational expenses incurred against files or office operations.", ["finance:record_expense"]],
      [OFFICE_PERMISSION_KEYS.requisitionsCreate, "Request Funds (Maker)", "Fund Requisition", "write", "Submit formal requests for money and cash disbursement against active files.", ["finance:request_funds"]],
      [OFFICE_PERMISSION_KEYS.requisitionsUpdateAmount, "Adjust Requisition Amount", "Requisition Review", "write", "Adjust requested petty-cash amounts prior to disbursement."],
      [OFFICE_PERMISSION_KEYS.requisitionsApprove, "Approve Funds (Checker)", "Dual-Custody Approval", "write", "Approve money requests and requisitions (Checker role, non-self).", ["finance:approve_funds"]],
      [OFFICE_PERMISSION_KEYS.requisitionsReject, "Reject Fund Requisition", "Dual-Custody Review", "write", "Reject pending or approved cash requisitions with a required reason."],
      [OFFICE_PERMISSION_KEYS.requisitionsDisburse, "Disburse Approved Funds", "Cash Custody", "write", "Disburse approved requisitions and credit staff wallets atomically.", ["finance:manage_wallets"]],
      ["office:expenses:manage_categories", "Manage Expense Categories", "Chart of Accounts", "write", "Create, edit, and delete expense categories and cost center allocations.", ["finance:manage_categories"]],
      [OFFICE_PERMISSION_KEYS.expensesArchive, "Void & Archive Expense", "Ledger Reversal", "danger", "Void or archive finalized expenses with mandatory ledger reversal entries.", ["finance:void_expense"]],
    ]),
    buildCategory("office", "Office Configuration & Settings", [
      [OFFICE_PERMISSION_KEYS.settingsRead, "View Office Config & Currency", "Office Settings", "read", "Inspect published configured page fields and active office currency settings."],
      [OFFICE_PERMISSION_KEYS.settingsManage, "Manage Office Config & Currency", "Configuration Center", "write", "Publish configured field schemas and set office currency prior to money records."],
      [OFFICE_PERMISSION_KEYS.invoiceTemplatesRead, "View Invoice Templates", "Invoice Templates", "read", "Inspect office invoice templates, header grids, token pools, and formula definitions."],
      [OFFICE_PERMISSION_KEYS.invoiceTemplatesManage, "Manage Invoice Templates", "Invoice Templates", "write", "Create, edit, duplicate, archive, set default, and delete office invoice templates."],
    ]),
    buildCategory("office", "Invoicing & Billing", [
      ["office:invoices:read", "View Invoices & Drafts", "Billing Ledger", "read", "View generated customer invoices, drafts, billing previews, and tax summaries.", ["invoice:view"]],
      ["office:invoices:read_details", "View Invoice Itemization", "Line Breakdown", "read", "Inspect itemized service rows, rate calculations, discounts, and ledger postings.", ["invoice:view_details"]],
      ["office:invoices:read_sensitive", "View Bank Account Details", "Payment Gateway", "read", "View sensitive client payment details, ACH credentials, and transaction tokens.", ["invoice:view_sensitive"]],
      ["office:invoices:read_archived", "View Archived Invoices", "Billing Archives", "read", "Browse archived customer invoices from past fiscal years and closed tax dockets.", ["invoice:view_archived"]],
      ["office:invoices:create_draft", "Create Invoice Draft", "Invoice Authoring", "write", "Create new invoice drafts from completed file milestones and template rules.", ["invoice:create_draft"]],
      ["office:invoices:fill_values", "Fill Invoice Rates & Quantities", "Draft Pricing", "write", "Enter manual numbers, rates, currency conversions, and values on drafts.", ["invoice:fill_values"]],
      ["office:invoices:edit_line_labels", "Customize Line Labels", "Invoice Presentation", "write", "Customize line item display labels, descriptions, and notes on drafts.", ["invoice:edit_line_labels"]],
      ["office:invoices:manage_optional_rows", "Manage Optional Services", "Service Customization", "write", "Add or remove prebuilt optional service line items on invoice drafts.", ["invoice:manage_optional_rows"]],
      ["office:invoices:author_formulas", "Author Custom Formulas", "Formula Builder", "write", "Use draft builder mode to write custom formulas, ad-hoc rows, and edit constants.", ["invoice:author_formulas"], "Advanced Dynamic Formula Invoicing"],
      ["office:invoices:finalize", "Finalize & Issue Invoice", "Revenue Recognition", "write", "Finalize and freeze invoice drafts into issued invoices (Ready to Bill).", ["invoice:finalize"]],
      ["office:invoices:revert", "Revert Invoice to Draft", "Billing Correction", "write", "Revert frozen or issued invoices back to draft for administrative correction.", ["invoice:revert"]],
      ["office:invoices:void", "Void Issued Invoice", "Invoice Cancellation", "danger", "Void issued or paid customer invoices with mandatory audit justification.", ["invoice:void"]],
      ["office:invoices:delete", "Delete Draft Invoice", "Draft Removal", "danger", "Permanently delete draft invoices prior to financial freeze.", ["invoice:delete"]],
    ]),
    buildCategory("office", "Workflows & Transitions", [
      ["office:workflows:read", "View Workflow Pipelines", "Process Engineering", "read", "View workflow status graphs, stage sequences, and progression criteria.", ["workflow:view"]],
      ["office:workflows:read_details", "View Stage Validations", "Validation Gates", "read", "Inspect stage field assignments, required document uploads, and validation gates.", ["workflow:view_details"]],
      ["office:workflows:read_sensitive", "View SLA Escalation Rules", "Process Rules", "read", "View sensitive workflow SLA deadlines, automated escalation alerts, and bypass rules.", ["workflow:view_sensitive"]],
      ["office:workflows:read_archived", "View Deprecated Pipelines", "Pipeline Archives", "read", "Browse decommissioned workflow status graphs and previous process configurations.", ["workflow:view_archived"]],
      ["office:workflows:create", "Create Workflow Pipeline", "Process Authoring", "write", "Design new workflow stage pipelines and status progression paths for office.", ["workflow:create"]],
      ["office:workflows:manage", "Manage & Publish Workflows", "Pipeline Maintenance", "write", "Create and edit folders, status nodes, state transitions, and publish versions.", ["workflow:manage"]],
      ["office:workflows:delete", "Delete Workflow Schema", "Process Removal", "danger", "Permanently delete unused workflow schemas and transition definitions.", ["workflow:delete"]],
    ]),
    buildCategory("office", "Inventory & E-Commerce", [
      [OFFICE_PERMISSION_KEYS.ecommerceProductsRead, "View Products & Catalog", "E-Commerce Catalog", "read", "View live inventory balances, warehouse stock levels, and product catalog.", ["inventory:view"]],
      ["office:ecommerce:products:read_details", "View Product Specifications", "Warehouse Bins", "read", "Inspect serial numbers, warehouse storage bin locations, and SKU technical specs.", ["inventory:view_details"]],
      ["office:ecommerce:products:read_sensitive", "View Cost & Purchase Prices", "Margin Confidentiality", "read", "View product cost / purchase prices and confidential vendor margin data.", ["inventory:view_sensitive"]],
      ["office:ecommerce:products:read_archived", "View Archived Products", "Stock Archives", "read", "Browse discontinued products, closed storage warehouses, and legacy parts.", ["inventory:view_archived"]],
      [OFFICE_PERMISSION_KEYS.ecommerceInventoryRead, "View Stock Movements", "Stock Ledger", "read", "Inspect stock adjustment logs, purchase inward entries, and sales dispatches."],
      [OFFICE_PERMISSION_KEYS.ecommerceOrdersRead, "View E-Commerce Orders", "Order Management", "read", "Inspect customer orders, fulfillment statuses, and order itemization."],
      [OFFICE_PERMISSION_KEYS.ecommerceCustomersRead, "View Storefront Customers", "E-Commerce CRM", "read", "Browse e-commerce customer profiles and order history."],
      [OFFICE_PERMISSION_KEYS.ecommerceSuppliersRead, "View Suppliers Directory", "Vendor Procurement", "read", "Inspect supplier contacts, procurement terms, and supplied SKUs."],
      [OFFICE_PERMISSION_KEYS.ecommerceProductsManage, "Manage Products & Media", "Catalog Administration", "write", "Add or edit products, unit pricing, categories, and product imagery.", ["inventory:create_product", "inventory:edit_product", "inventory:manage_categories"]],
      [OFFICE_PERMISSION_KEYS.ecommerceInventoryAdjust, "Adjust Warehouse Stock", "Stock Custody", "write", "Record manual stock inflows, corrections, and warehouse write-offs."],
      [OFFICE_PERMISSION_KEYS.ecommerceOrdersCreate, "Create & Confirm Orders", "Order Fulfillment", "write", "Create storefront orders and confirm purchase/sales stock dispatches.", ["inventory:confirm_purchase", "inventory:confirm_sale"]],
      [OFFICE_PERMISSION_KEYS.ecommerceOrdersManage, "Manage & Cancel Orders", "Order Lifecycle", "write", "Advance fulfillment states or cancel confirmed orders with stock reversal.", ["inventory:cancel_purchase", "inventory:cancel_sale"]],
      [OFFICE_PERMISSION_KEYS.ecommerceCustomersManage, "Manage Storefront Customers", "E-Commerce CRM", "write", "Create and edit storefront customer accounts and configured fields."],
      [OFFICE_PERMISSION_KEYS.ecommerceSuppliersManage, "Manage Suppliers", "Vendor Procurement", "write", "Onboard and update supplier records and configured vendor fields."],
      [OFFICE_PERMISSION_KEYS.ecommerceReviewsManage, "Moderate Product Reviews", "Storefront Moderation", "write", "Approve, hide, or respond to customer product reviews."],
      [OFFICE_PERMISSION_KEYS.ecommerceProductsArchive, "Archive Product from Catalog", "Catalog Retention", "danger", "Soft-archive discontinued or obsolete products from the active catalog.", ["inventory:delete_product"]],
      [OFFICE_PERMISSION_KEYS.ecommerceCustomersArchive, "Archive Storefront Customer", "Customer Retention", "danger", "Soft-archive inactive storefront customer records."],
      [OFFICE_PERMISSION_KEYS.ecommerceSuppliersArchive, "Archive Supplier Record", "Vendor Retention", "danger", "Soft-archive discontinued supplier accounts."],
    ]),
    buildCategory("office", "Member Workspace & Duties", [
      ["member:workspace:read", "View Member Workspace", "Branch Member", "read", "Open assigned branch workspace summary, shift status, and team context."],
      ["member:tasks:read", "View Member Duty Checklist", "Member Tasks", "read", "Inspect personal shift tasks and assigned operational checklist items."],
      ["member:tasks:create", "Create Member Task", "Member Tasks", "write", "Add shift checklist duties within an assigned department."],
      ["member:tasks:update", "Update Member Task Status", "Member Tasks", "write", "Toggle shift task completion status and track progress."],
      ["member:activities:read", "View Member Activity Feed", "Member History", "read", "View personal shift and task activity log entries."],
    ]),
  ],
};

export const CANONICAL_PERMISSION_CATALOG: PermissionCatalogDto = {
  catalogVersion: PERMISSION_CATALOG_VERSION,
  updatedAt: PERMISSION_CATALOG_UPDATED_AT,
  scopes: [PLATFORM_SCOPE, TENANT_SCOPE, OFFICE_SCOPE],
};
