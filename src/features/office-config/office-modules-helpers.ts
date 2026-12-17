import type { OfficeModuleDto, OfficeModuleKey } from "@/contracts";
import type { TermsDictionary } from "@/lib/terms";

export interface OfficeModuleCatalogEntry {
  readonly moduleKey: OfficeModuleKey;
  readonly name: string;
  readonly description: string;
  readonly disableImpact: string;
}

export function getOfficeModuleCatalog(terms: TermsDictionary): readonly OfficeModuleCatalogEntry[] {
  return [
    {
      moduleKey: "commerce",
      name: "E-Commerce",
      description: `Products, variants, stock inventory, orders, and customers for this ${terms.office}.`,
      disableImpact: `Turning off E-Commerce hides Products, Inventory, Orders, and Customers from navigation and blocks E-Commerce routes for everyone in this ${terms.office}.`,
    },
  ];
}

export function formatModuleEnabledMeta(dto: OfficeModuleDto): string {
  const raw = dto.enabledAt?.trim();
  if (!raw) return "Enabled";
  const date = new Date(raw);
  const formattedDate = Number.isNaN(date.getTime())
    ? raw
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  return `Enabled on ${formattedDate}`;
}
