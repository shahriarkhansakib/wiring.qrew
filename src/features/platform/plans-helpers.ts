import { isApiError, type ApiError } from "@/api";
import type { PlanEntitlementDto, SubscriptionPlanDto } from "@/contracts";
import { formatMoney } from "@/lib/money";
import { terms } from "@/lib/terms";

export const DEFAULT_PLAN_CURRENCY = "USD";

export type PlanFormField =
  | "name"
  | "badge"
  | "tagline"
  | "accentColor"
  | "currency"
  | "monthlyPrice"
  | "annualPrice"
  | "offices"
  | "staff"
  | "storageGB"
  | "invoicesPerMonth"
  | "auditRetention"
  | "supportSla"
  | "entitlements";

export type FieldErrors = Partial<Record<PlanFormField, string>>;

export function planFormFieldFor(field: string | undefined): PlanFormField | null {
  if (!field) return null;
  if (field === "key" || field === "name") return "name";
  if (field === "monthlyPriceMinor") return "monthlyPrice";
  if (field === "annualPriceMinor") return "annualPrice";
  if (field.startsWith("entitlements")) return "entitlements";
  const quota = /^quotas\.(offices|staff|storageGB|invoicesPerMonth)$/.exec(field);
  if (quota) return quota[1] as PlanFormField;
  const direct: PlanFormField[] = [
    "badge",
    "tagline",
    "accentColor",
    "currency",
    "auditRetention",
    "supportSla",
  ];
  return (direct as string[]).includes(field) ? (field as PlanFormField) : null;
}

export function describeSaveError(error: ApiError | Error): {
  fields: FieldErrors;
  form: string | null;
} {
  if (!isApiError(error)) return { fields: {}, form: error.message };
  if (error.isForbidden) {
    return {
      fields: {},
      form: "You don't have permission to change plans (platform.plan.update).",
    };
  }
  const fields: FieldErrors = {};
  let unmapped = false;
  for (const detail of error.details) {
    const field = planFormFieldFor(detail.field);
    if (field && !fields[field]) fields[field] = detail.message;
    if (!field) unmapped = true;
  }
  const hasFields = Object.keys(fields).length > 0;
  return { fields, form: error.status === 409 || unmapped || !hasFields ? error.message : null };
}

export function parseQuota(value: string): number | null {
  return /^\d+$/.test(value.trim()) && Number(value) >= 1 ? Number(value) : null;
}

export function getBaselineEntitlements(plans: readonly SubscriptionPlanDto[]): PlanEntitlementDto[] {
  const starter = plans.find((p) => p.key === "Starter") || plans[0];
  if (starter && starter.entitlements.length > 0) {
    return starter.entitlements.map((e, idx) => ({
      name: e.name,
      included: idx < 6,
    }));
  }
  return [
    { name: "Advanced Dynamic Formula Invoicing", included: true },
    { name: "Multi-Currency & Real-Time FX Conversion", included: true },
    { name: "Custom RBAC Role Matrix Builder", included: true },
    { name: "REST API & Webhooks Access", included: false },
    { name: `Custom Domain & ${terms.Tenant} White-labeling`, included: false },
    { name: "Dedicated Account Manager & 99.99% SLA", included: false },
  ];
}

export function formatCount(amount: number): string {
  return amount.toLocaleString("en-US");
}

export function formatTotals(totals: Map<string, number>): string {
  if (totals.size === 0) return "—";
  return [...totals.entries()].map(([currency, minor]) => formatMoney(minor, currency)).join(" · ");
}

export interface MatrixRowSpec {
  readonly category: string;
  readonly name: string;
  readonly getter?: (p: SubscriptionPlanDto) => string | number;
  readonly entitlement?: string;
}

export function buildMatrixRows(plans: readonly SubscriptionPlanDto[]): MatrixRowSpec[] {
  const coreRows: MatrixRowSpec[] = [
    {
      category: `${terms.Offices} & Locations`,
      name: `Max Regional ${terms.Offices} / Ports`,
      getter: (p) => (p.quotas.offices >= 999 ? "Unlimited" : p.quotas.offices),
    },
    {
      category: "User Management",
      name: "Staff & Operational Seats",
      getter: (p) => (p.quotas.staff >= 999 ? "Unlimited" : p.quotas.staff),
    },
    {
      category: "Storage & Files",
      name: "Operational Document Storage",
      getter: (p) =>
        p.quotas.storageGB >= 1000 ? `${p.quotas.storageGB / 1000} TB` : `${p.quotas.storageGB} GB`,
    },
    {
      category: "Billing & Invoicing",
      name: "Invoices Generated / Month",
      getter: (p) =>
        p.quotas.invoicesPerMonth >= 9999 ? "Unlimited" : formatCount(p.quotas.invoicesPerMonth),
    },
    {
      category: "Billing & Invoicing",
      name: "Dynamic Formula Invoicing",
      entitlement: "Advanced Dynamic Formula Invoicing",
    },
    {
      category: "Billing & Invoicing",
      name: "Multi-Currency & FX Engine",
      entitlement: "Multi-Currency & Real-Time FX Conversion",
    },
    {
      category: "Security & Access",
      name: "Granular RBAC Matrix Builder",
      entitlement: "Custom RBAC Role Matrix Builder",
    },
    {
      category: "Security & Access",
      name: "Audit Trail Retention",
      getter: (p) =>
        p.auditRetention ||
        (p.key === "Starter"
          ? "30 Days"
          : p.key === "Standard"
            ? "90 Days"
            : p.key === "Professional"
              ? "1 Year"
              : "Unlimited Vault"),
    },
    {
      category: "Integration & API",
      name: "REST API & Webhooks Access",
      entitlement: "REST API & Webhooks Access",
    },
    {
      category: "Branding & SLA",
      name: "Custom Domain & White-labeling",
      entitlement: `Custom Domain & ${terms.Tenant} White-labeling`,
    },
    {
      category: "Support & SLA",
      name: "Support Response SLA",
      getter: (p) =>
        p.supportSla ||
        (p.key === "Starter"
          ? "24h Standard"
          : p.key === "Standard"
            ? "8h Business"
            : p.key === "Professional"
              ? "2h Expedited"
              : "15m Dedicated TAM"),
    },
  ];

  const seenEntitlements = new Set(
    coreRows.map((r) => r.entitlement?.toLowerCase()).filter(Boolean) as string[]
  );
  const baselinePrefixes = [
    "up to ",
    "staff seats",
    "standard invoice",
    "standard & sectioned",
    "unlimited custom",
    "operational files",
    "dedicated secure cloud",
    "standard email",
    "priority support",
    "expedited 24/7",
    "dedicated technical account",
    "30-day audit",
    "90-day audit",
    "1-year comprehensive",
    "unlimited immutable audit",
    "dedicated account manager",
  ];

  for (const plan of plans) {
    for (const ent of plan.entitlements) {
      const lower = ent.name.toLowerCase();
      if (seenEntitlements.has(lower)) continue;
      if (baselinePrefixes.some((prefix) => lower.startsWith(prefix))) continue;
      seenEntitlements.add(lower);
      coreRows.push({
        category: "Custom Capabilities",
        name: ent.name,
        entitlement: ent.name,
      });
    }
  }

  return coreRows;
}
