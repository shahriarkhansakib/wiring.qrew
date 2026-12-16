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
  const date = new Date(dto.enabledAt);
  const formattedDate = Number.isNaN(date.getTime())
    ? dto.enabledAt
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  return dto.enabledBy
    ? `Enabled on ${formattedDate} by ${dto.enabledBy}`
    : `Enabled on ${formattedDate}`;
}
