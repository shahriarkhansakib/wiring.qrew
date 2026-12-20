import type { DeliveryChannelRule } from "@/contracts";
import { majorNumberToMinor } from "@/lib/money";

export function computeDeliveryFee(rule: DeliveryChannelRule, subtotalMinor: number): number {
  if (!rule.enabled || rule.feeType === "disabled") return 0;
  if (
    rule.feeType === "free_above" &&
    rule.freeAboveMinor !== null &&
    subtotalMinor >= rule.freeAboveMinor
  ) {
    return 0;
  }
  return rule.flatFeeMinor;
}

export function parseMajorToMinorSafe(rawValue: string, currency: string): number {
  if (!rawValue.trim()) return 0;
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return majorNumberToMinor(parsed, currency);
}

export function hasDeliveryRuleChanges(
  saved: { webOrders: DeliveryChannelRule; staffOrders: DeliveryChannelRule } | undefined,
  webRule: DeliveryChannelRule | null,
  staffRule: DeliveryChannelRule | null
): boolean {
  if (!saved || !webRule || !staffRule) return false;
  return (
    JSON.stringify(webRule) !== JSON.stringify(saved.webOrders) ||
    JSON.stringify(staffRule) !== JSON.stringify(saved.staffOrders)
  );
}

export function hasPaymentSettingsChanges(
  saved: { cashOnDeliveryEnabled: boolean; cashOnDeliveryInstructions: string } | undefined,
  codEnabled: boolean,
  instructions: string
): boolean {
  if (!saved) return false;
  return (
    codEnabled !== saved.cashOnDeliveryEnabled ||
    instructions !== saved.cashOnDeliveryInstructions
  );
}

export function normalizePaymentInstructions(value: string): string {
  return value.trim().slice(0, 500);
}
