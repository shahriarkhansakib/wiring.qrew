export interface PlanQuotas {
  offices: number;
  staff: number;
  clients: number;
  storageGB: number;
  invoicesPerMonth: number;
}

export interface PlanEntitlement {
  name: string;
  included: boolean;
}

export interface SubscriptionPlan {
  id: string;
  key: string;
  name: string;
  tagline: string;
  badge: string;
  accentColor?: string;
  /** ISO 4217 code of both prices. Missing on plans saved before #16: read as USD. */
  currency?: string;
  /** Major units (49 = $49). The API converts to integer minor units (src/mocks/mappers.ts). */
  monthlyPrice: number;
  annualPrice: number;
  isPopular: boolean;
  isCustom: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas: PlanQuotas;
  entitlements: PlanEntitlement[];
}

export interface CreateSubscriptionPlanInput {
  key?: string;
  name: string;
  tagline?: string;
  badge?: string;
  accentColor?: string;
  currency?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  isPopular?: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas?: Partial<PlanQuotas>;
  entitlements?: PlanEntitlement[];
}

export interface UpdateSubscriptionPlanInput {
  key?: string;
  name?: string;
  tagline?: string;
  badge?: string;
  accentColor?: string;
  currency?: string;
  monthlyPrice?: number;
  annualPrice?: number;
  isPopular?: boolean;
  auditRetention?: string;
  supportSla?: string;
  quotas?: Partial<PlanQuotas>;
  entitlements?: PlanEntitlement[];
}

export interface DeleteSubscriptionPlanResult {
  deleted: SubscriptionPlan;
  reassignedCount: number;
  fallbackPlanKey: string;
}
