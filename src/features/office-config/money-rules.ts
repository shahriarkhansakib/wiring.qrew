import { WalletsControlsSchema, type OfficeModuleConfigDto, type WalletsControls } from "@/contracts";

/** The Wallets switches as the form holds them: a missing switch is off. */
export type MoneyRulesDraft = Readonly<Required<WalletsControls>>;

const MONEY_RULE_LABELS: Readonly<Record<keyof MoneyRulesDraft, string>> = {
  ownMoneyOnly: "Own money only",
  flagSelfApproval: "Flag self-approval",
  flagApprovalAboveRequest: "Flag approval above the request",
};

export function readMoneyRules(dto: OfficeModuleConfigDto): MoneyRulesDraft {
  const controls = WalletsControlsSchema.safeParse(dto.config.controls).data;
  return {
    ownMoneyOnly: controls?.ownMoneyOnly ?? false,
    flagSelfApproval: controls?.flagSelfApproval ?? false,
    flagApprovalAboveRequest: controls?.flagApprovalAboveRequest ?? false,
  };
}

/** Left out of a save, Qrew keeps the stored switches, so only a real change is sent. */
export function moneyRulesChanged(draft: MoneyRulesDraft, baseline: OfficeModuleConfigDto): boolean {
  const saved = readMoneyRules(baseline);
  return (Object.keys(MONEY_RULE_LABELS) as (keyof MoneyRulesDraft)[]).some(
    (key) => draft[key] !== saved[key]
  );
}

/** The switches another session changed, for the conflict message. */
export function diffMoneyRules(baseline: OfficeModuleConfigDto, latest: OfficeModuleConfigDto) {
  const previous = readMoneyRules(baseline);
  const next = readMoneyRules(latest);
  return (Object.keys(MONEY_RULE_LABELS) as (keyof MoneyRulesDraft)[])
    .filter((key) => previous[key] !== next[key])
    .map((key) => ({ field: MONEY_RULE_LABELS[key], serverValue: next[key] ? "on" : "off" }));
}
