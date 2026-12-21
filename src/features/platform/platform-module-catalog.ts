import { isApiError } from "@/api";
import {
  OFFICE_MODULE_DEPENDENCIES,
  type OfficeModuleKey,
} from "@/contracts";
import type { TermsDictionary } from "@/lib/terms";

export interface PlatformModuleCatalogItem {
  readonly moduleKey: OfficeModuleKey;
  readonly name: string;
  readonly category: "feature" | "admin";
  readonly description: string;
  readonly dependsOn: readonly OfficeModuleKey[];
  readonly dependents: readonly OfficeModuleKey[];
}

export function getPlatformModuleCatalog(
  terms: TermsDictionary
): readonly PlatformModuleCatalogItem[] {
  const items: Omit<PlatformModuleCatalogItem, "dependsOn" | "dependents">[] = [
    {
      moduleKey: "products",
      name: "Products",
      category: "feature",
      description: `Product catalog, variants, and product images for this ${terms.office}.`,
    },
    {
      moduleKey: "inventory",
      name: "Inventory",
      category: "feature",
      description: `Stock levels, low-stock alerts, and stock movements for this ${terms.office}.`,
    },
    {
      moduleKey: "clients",
      name: "Clients",
      category: "feature",
      description: `Client directory and profiles for this ${terms.office}.`,
    },
    {
      moduleKey: "orders",
      name: "Orders",
      category: "feature",
      description: `Order intake, fulfillment, and courier tracking for this ${terms.office}.`,
    },
    {
      moduleKey: "suppliers",
      name: "Suppliers",
      category: "feature",
      description: `Vendor and supplier records for this ${terms.office}.`,
    },
    {
      moduleKey: "channels",
      name: "Channels",
      category: "feature",
      description: `External sales channel connections and sync for this ${terms.office}.`,
    },
    {
      moduleKey: "ops_files",
      name: "Operations Files",
      category: "feature",
      description: `Operational file tracking and stage workflows for this ${terms.office}.`,
    },
    {
      moduleKey: "workspace_tasks",
      name: "Workspace Tasks",
      category: "feature",
      description: `Task queues and operational assignments for this ${terms.office}.`,
    },
    {
      moduleKey: "wallets",
      name: "Wallets",
      category: "feature",
      description: `${terms.Member} wallets, requisitions and balances for this ${terms.office}.`,
    },
    {
      moduleKey: "expenses",
      name: "Expenses",
      category: "feature",
      description: `Expenses paid from wallets and expense categories for this ${terms.office}.`,
    },
    {
      moduleKey: "finances",
      name: "Finances",
      category: "feature",
      description: `Client ledger, payments and client credit for this ${terms.office}.`,
    },
    {
      moduleKey: "invoices",
      name: "Invoices",
      category: "feature",
      description: `Invoices with calculated totals and PDF export for this ${terms.office}.`,
    },
    {
      moduleKey: "office_config",
      name: `${terms.Office} Config`,
      category: "admin",
      description: `Configuration center for ${terms.office} roles, custom fields, templates, and theme defaults.`,
    },
    {
      moduleKey: "roles",
      name: "Roles & Permissions",
      category: "admin",
      description: `Custom role studio and permission assignment in ${terms.Office} Config.`,
    },
    {
      moduleKey: "members",
      name: "Staff Management",
      category: "admin",
      description: `Staff directory and ${terms.member} management in ${terms.Office} Admin.`,
    },
    {
      moduleKey: "custom_fields",
      name: "Custom Fields",
      category: "admin",
      description: `Custom field definitions in ${terms.Office} Config.`,
    },
    {
      moduleKey: "settings",
      name: "Settings",
      category: "admin",
      description: `General configuration and operating defaults in ${terms.Office} Config.`,
    },
    {
      moduleKey: "theme",
      name: "Theme",
      category: "admin",
      description: `Appearance preset and color mode defaults in ${terms.Office} Config.`,
    },
    {
      moduleKey: "invoice_templates",
      name: "Invoice Templates",
      category: "admin",
      description: `Printable and custom invoice templates in ${terms.Office} Config.`,
    },
    {
      moduleKey: "dashboard_config",
      name: "Dashboard Config",
      category: "admin",
      description: `Dashboard layout and section configuration in ${terms.Office} Config.`,
    },
  ];

  return items.map((item) => ({
    ...item,
    dependsOn: OFFICE_MODULE_DEPENDENCIES[item.moduleKey],
    dependents: (
      Object.entries(OFFICE_MODULE_DEPENDENCIES) as Array<
        [OfficeModuleKey, readonly OfficeModuleKey[]]
      >
    )
      .filter(([, deps]) => deps.includes(item.moduleKey))
      .map(([candidate]) => candidate),
  }));
}

/** Collects transitive missing dependencies needed to add `target` to `current`. */
export function collectTransitiveMissingDependencies(
  target: OfficeModuleKey,
  current: ReadonlySet<OfficeModuleKey>
): OfficeModuleKey[] {
  const missing = new Set<OfficeModuleKey>();
  const visit = (key: OfficeModuleKey) => {
    for (const dep of OFFICE_MODULE_DEPENDENCIES[key]) {
      if (!current.has(dep) && !missing.has(dep)) {
        missing.add(dep);
        visit(dep);
      }
    }
  };
  visit(target);
  return [...missing];
}

/** Collects transitive dependents in `current` that would break if `target` is removed. */
export function collectTransitiveDependents(
  target: OfficeModuleKey,
  current: ReadonlySet<OfficeModuleKey>
): OfficeModuleKey[] {
  const dependents = new Set<OfficeModuleKey>();
  const visit = (key: OfficeModuleKey) => {
    for (const [candidate, deps] of Object.entries(OFFICE_MODULE_DEPENDENCIES) as Array<
      [OfficeModuleKey, readonly OfficeModuleKey[]]
    >) {
      if (current.has(candidate) && deps.includes(key) && !dependents.has(candidate)) {
        dependents.add(candidate);
        visit(candidate);
      }
    }
  };
  visit(target);
  return [...dependents];
}

export function formatPlatformModuleApiError(
  err: unknown,
  nameByKey: ReadonlyMap<OfficeModuleKey, string>,
  fallback: string
): string {
  if (!isApiError(err)) return fallback;
  if (err.status === 403) {
    return err.message || "You do not have permission to update module grants.";
  }
  if (err.status === 409) {
    const details = err.details ?? [];
    const listedKeys = details
      .map((d) => nameByKey.get(d.message as OfficeModuleKey) ?? d.message)
      .filter(Boolean);
    if (err.code === "MODULE_DEPENDENCY_MISSING" && listedKeys.length > 0) {
      return `Missing required dependencies: ${listedKeys.join(", ")}.`;
    }
    if (err.code === "MODULE_HAS_DEPENDENTS" && listedKeys.length > 0) {
      return `Still required by enabled modules: ${listedKeys.join(", ")}.`;
    }
  }
  return err.message || fallback;
}

export function formatModuleRelationText(
  prefix: string,
  keys: readonly OfficeModuleKey[],
  nameByKey: ReadonlyMap<OfficeModuleKey, string>
): string | null {
  if (keys.length === 0) return null;
  return `${prefix}: ${keys.map((k) => nameByKey.get(k) ?? k).join(", ")}`;
}
