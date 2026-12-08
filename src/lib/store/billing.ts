import { isCurrencyCode } from "@/contracts/proposed/currency";
import { BILLING_SEED } from "../seed/billing";
import type {
  CreateSubscriptionPlanInput,
  DeleteSubscriptionPlanResult,
  SubscriptionPlan,
  UpdateSubscriptionPlanInput,
} from "../types/billing";
import { uuidV7 } from "../uuid-v7";
import type { StoreContext } from "./context";

function normalizePlanHexColor(raw?: string | null): string {
  const s = String(raw || "").trim();
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : "";
}

/**
 * Plan currency: a circulating ISO 4217 code (src/contracts/proposed/currency.ts). Missing
 * (plans saved before #16), unknown or withdrawn codes read as USD.
 */
export const DEFAULT_PLAN_CURRENCY = "USD";

export function normalizePlanCurrency(raw?: string | null): string {
  const s = String(raw || "").trim().toUpperCase();
  return isCurrencyCode(s) ? s : DEFAULT_PLAN_CURRENCY;
}

export function getSubscriptionPlans(ctx: StoreContext): SubscriptionPlan[] {
  if (!ctx.data.subscriptionPlans || ctx.data.subscriptionPlans.length === 0) {
    ctx.data.subscriptionPlans = ctx.clone(BILLING_SEED || []);
    ctx.save();
  }
  return ctx.clone(ctx.data.subscriptionPlans);
}

export function getSubscriptionPlan(ctx: StoreContext, planIdOrKey: string): SubscriptionPlan | null {
  const plans = getSubscriptionPlans(ctx);
  const target = (planIdOrKey || "").toLowerCase();
  return plans.find((p) => p.id === planIdOrKey || p.key.toLowerCase() === target) || null;
}

export function createSubscriptionPlan(
  ctx: StoreContext,
  planData: CreateSubscriptionPlanInput,
): SubscriptionPlan {
  if (!ctx.data.subscriptionPlans || ctx.data.subscriptionPlans.length === 0) {
    ctx.data.subscriptionPlans = ctx.clone(BILLING_SEED || []);
  }

  const name = (planData?.name ? String(planData.name) : "").trim();
  if (!name) {
    throw new Error("Tier name is required.");
  }

  const key = (planData.key ? String(planData.key) : name).trim();
  const duplicate = ctx.data.subscriptionPlans.some(
    (p) => p.key.toLowerCase() === key.toLowerCase() || p.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`A subscription tier named "${name}" already exists.`);
  }

  const id = uuidV7();

  const baselineEntitlements = (BILLING_SEED && BILLING_SEED[0]?.entitlements) || [];
  const entitlements =
    Array.isArray(planData.entitlements) && planData.entitlements.length > 0
      ? planData.entitlements
          .map((e) => ({
            name: String(e?.name || "").trim(),
            included: Boolean(e?.included),
          }))
          .filter((e) => e.name)
      : baselineEntitlements.map((e) => ({ name: e.name, included: false }));

  const newPlan: SubscriptionPlan = {
    id,
    key,
    name,
    tagline: (planData.tagline || "").trim(),
    badge: (planData.badge !== undefined ? String(planData.badge) : "Custom Tier").trim(),
    accentColor: normalizePlanHexColor(planData.accentColor),
    currency: normalizePlanCurrency(planData.currency),
    monthlyPrice: Math.max(0, Number(planData.monthlyPrice) || 0),
    annualPrice: Math.max(0, Number(planData.annualPrice) || 0),
    isPopular: Boolean(planData.isPopular),
    isCustom: true,
    auditRetention: (planData.auditRetention || "1 Year").trim(),
    supportSla: (planData.supportSla || "4h Priority").trim(),
    quotas: {
      offices: Math.max(1, parseInt(String(planData.quotas?.offices ?? 10), 10) || 10),
      staff: Math.max(1, parseInt(String(planData.quotas?.staff ?? 50), 10) || 50),
      clients: Math.max(1, parseInt(String(planData.quotas?.clients ?? 500), 10) || 500),
      storageGB: Math.max(1, parseInt(String(planData.quotas?.storageGB ?? 250), 10) || 250),
      invoicesPerMonth: Math.max(
        1,
        parseInt(String(planData.quotas?.invoicesPerMonth ?? 2500), 10) || 2500,
      ),
    },
    entitlements,
  };

  // Single "Best Choice" spotlight: demote other tiers if this new tier is marked popular
  if (newPlan.isPopular) {
    ctx.data.subscriptionPlans.forEach((p) => {
      p.isPopular = false;
      if (p.badge === "Most Popular" || p.badge === "Best Choice") {
        p.badge = "";
      }
    });
  }

  ctx.data.subscriptionPlans.push(newPlan);
  ctx.addAuditLog(
    ctx.data.currentUser?.name || "Platform Admin",
    "CREATE_SUBSCRIPTION_PLAN",
    "Subscription Plan",
    id,
    `Created custom subscription tier "${name}" ($${newPlan.monthlyPrice}/mo)`,
  );
  ctx.save();
  return ctx.clone(newPlan);
}

export function updateSubscriptionPlan(
  ctx: StoreContext,
  planId: string,
  updates: UpdateSubscriptionPlanInput,
): SubscriptionPlan | null {
  if (!ctx.data.subscriptionPlans || ctx.data.subscriptionPlans.length === 0) {
    ctx.data.subscriptionPlans = ctx.clone(BILLING_SEED || []);
  }
  const target = (planId || "").toLowerCase();
  const idx = ctx.data.subscriptionPlans.findIndex(
    (p) => p.id === planId || p.key.toLowerCase() === target,
  );
  if (idx === -1) return null;

  const old = ctx.data.subscriptionPlans[idx];
  const nextUpdates: UpdateSubscriptionPlanInput = { ...updates };

  if (typeof nextUpdates.name === "string") {
    const trimmedName = nextUpdates.name.trim();
    if (!trimmedName) {
      throw new Error("Tier name is required.");
    }
    const nextKey = (nextUpdates.key ? String(nextUpdates.key) : trimmedName).trim();
    const collision = ctx.data.subscriptionPlans.some(
      (p, i) =>
        i !== idx &&
        (p.key.toLowerCase() === nextKey.toLowerCase() ||
          p.name.toLowerCase() === trimmedName.toLowerCase()),
    );
    if (collision) {
      throw new Error(`Another subscription tier named "${trimmedName}" already exists.`);
    }
    nextUpdates.name = trimmedName;
    nextUpdates.key = nextKey;

    if (old.key.toLowerCase() !== nextKey.toLowerCase() && Array.isArray(ctx.data.tenants)) {
      ctx.data.tenants.forEach((t) => {
        if ((t.plan || "").toLowerCase() === old.key.toLowerCase()) {
          t.plan = nextKey;
        }
      });
    }
  } else {
    delete nextUpdates.name;
    delete nextUpdates.key;
  }

  if (nextUpdates.accentColor !== undefined) {
    nextUpdates.accentColor = normalizePlanHexColor(nextUpdates.accentColor);
  }
  if (nextUpdates.currency !== undefined) {
    nextUpdates.currency = normalizePlanCurrency(nextUpdates.currency);
  }

  // Single "Best Choice" spotlight: demote all other tiers when this tier is promoted
  if (nextUpdates.isPopular === true) {
    ctx.data.subscriptionPlans.forEach((p, i) => {
      if (i !== idx) {
        p.isPopular = false;
        if (p.badge === "Most Popular" || p.badge === "Best Choice") {
          p.badge = "";
        }
      }
    });
  }

  ctx.data.subscriptionPlans[idx] = {
    ...old,
    ...nextUpdates,
    quotas: {
      ...old.quotas,
      ...(nextUpdates.quotas || {}),
    },
    entitlements: Array.isArray(nextUpdates.entitlements)
      ? nextUpdates.entitlements
      : old.entitlements,
  };

  ctx.addAuditLog(
    ctx.data.currentUser?.name || "Platform Admin",
    "UPDATE_SUBSCRIPTION_PLAN",
    "Subscription Plan",
    old.id,
    `Updated pricing and entitlement configuration for plan "${ctx.data.subscriptionPlans[idx].name}"`,
  );
  ctx.save();
  return ctx.clone(ctx.data.subscriptionPlans[idx]);
}

export function deleteSubscriptionPlan(
  ctx: StoreContext,
  planIdOrKey: string,
  fallbackPlanKey: string | null = null,
): DeleteSubscriptionPlanResult | null {
  if (!ctx.data.subscriptionPlans || ctx.data.subscriptionPlans.length === 0) {
    ctx.data.subscriptionPlans = ctx.clone(BILLING_SEED || []);
  }
  const needle = (planIdOrKey || "").toLowerCase();
  const idx = ctx.data.subscriptionPlans.findIndex(
    (p) => p.id === planIdOrKey || p.key.toLowerCase() === needle,
  );
  if (idx === -1) return null;

  const target = ctx.data.subscriptionPlans[idx];
  if (ctx.data.subscriptionPlans.length <= 1) {
    throw new Error(
      "At least one subscription tier must remain. Use Reset Defaults to restore baseline pricing.",
    );
  }

  ctx.data.subscriptionPlans.splice(idx, 1);

  const remaining = ctx.data.subscriptionPlans;
  let resolvedFallback: string | null = null;
  if (fallbackPlanKey) {
    const fbLower = String(fallbackPlanKey).toLowerCase();
    const match = remaining.find(
      (p) => p.key.toLowerCase() === fbLower || p.id === fallbackPlanKey,
    );
    if (match) resolvedFallback = match.key;
  }
  if (!resolvedFallback) {
    const enterprisePlan = remaining.find((p) => p.key.toLowerCase() === "enterprise");
    resolvedFallback = enterprisePlan
      ? enterprisePlan.key
      : remaining[0]
        ? remaining[0].key
        : "Enterprise";
  }

  let reassignedCount = 0;
  if (Array.isArray(ctx.data.tenants)) {
    ctx.data.tenants.forEach((t) => {
      if ((t.plan || "").toLowerCase() === target.key.toLowerCase()) {
        t.plan = resolvedFallback as string;
        reassignedCount += 1;
      }
    });
  }

  ctx.addAuditLog(
    ctx.data.currentUser?.name || "Platform Admin",
    "DELETE_SUBSCRIPTION_PLAN",
    "Subscription Plan",
    target.id,
    `Removed custom subscription tier "${target.name}"${reassignedCount > 0 ? ` and reassigned ${reassignedCount} tenant(s) to ${resolvedFallback}` : ""}`,
  );
  ctx.save();
  return {
    deleted: ctx.clone(target),
    reassignedCount,
    fallbackPlanKey: resolvedFallback,
  };
}

/**
 * Restores the built-in plans and deletes every custom plan. Tenants on a deleted custom plan
 * move to Enterprise (or the first built-in plan); other tenants keep their plan.
 */
export function resetSubscriptionPlans(ctx: StoreContext): SubscriptionPlan[] {
  const previous = ctx.data.subscriptionPlans || [];
  ctx.data.subscriptionPlans = ctx.clone(BILLING_SEED || []);
  const builtInKeys = new Set(ctx.data.subscriptionPlans.map((p) => p.key.toLowerCase()));
  const deletedKeys = new Set(
    previous.map((p) => p.key.toLowerCase()).filter((key) => !builtInKeys.has(key)),
  );
  const fallbackKey =
    ctx.data.subscriptionPlans.find((p) => p.key.toLowerCase() === "enterprise")?.key ||
    ctx.data.subscriptionPlans[0]?.key ||
    "Enterprise";
  let reassignedCount = 0;
  (ctx.data.tenants || []).forEach((t) => {
    if (deletedKeys.has((t.plan || "").toLowerCase())) {
      t.plan = fallbackKey;
      reassignedCount += 1;
    }
  });
  ctx.addAuditLog(
    ctx.data.currentUser?.name || "Platform Admin",
    "RESET_SUBSCRIPTION_PLANS",
    "Subscription Plan",
    "all",
    `Reset all subscription plans and pricing tiers to factory defaults${reassignedCount > 0 ? ` and moved ${reassignedCount} tenant(s) to ${fallbackKey}` : ""}`,
  );
  ctx.save();
  return ctx.clone(ctx.data.subscriptionPlans);
}
