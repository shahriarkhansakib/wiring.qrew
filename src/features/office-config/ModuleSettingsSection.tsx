"use client";

import React from "react";
import { useSetupScope } from "@/api";
import { Grid, Input, Section } from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { MODULE_NUMBERING_DEFAULTS } from "@/lib/module-labels";
import type { ModuleConfigFormDraft } from "./module-config-helpers";
import { ModuleNumberingSection } from "./ModuleNumberingSection";
import { WalletsMoneyRulesSection } from "./WalletsMoneyRulesSection";

interface ModuleSettingsSectionProps {
  readonly moduleKey: OfficeModuleKey;
  readonly currencyCode: string;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

export function ModuleSettingsSection({
  moduleKey,
  currencyCode,
  draft,
  disabled,
  fieldErrors,
  onChange,
}: ModuleSettingsSectionProps) {
  const setupScope = useSetupScope();
  if (moduleKey === "orders") {
    return (
      <Section
        title="Orders Settings"
        description="Defaults applied when new orders are created."
      >
        <Grid columns={{ base: 1, sm: 2 }} gap="4">
          <Input
            label="Order number prefix"
            value={draft.numberPrefix}
            placeholder="ORD-"
            disabled={disabled}
            error={fieldErrors["config.numbering.prefix"]}
            hint="Letters, numbers, hyphens, or underscores (max 16 chars)."
            onChange={(e) => onChange({ numberPrefix: e.target.value })}
          />
          <Input
            label={`Default delivery fee (${currencyCode})`}
            value={draft.defaultDeliveryFeeInput}
            placeholder="0.00"
            disabled={disabled}
            error={fieldErrors["config.defaultDeliveryFeeMinor"]}
            hint="Enter 0 for free delivery by default."
            onChange={(e) => onChange({ defaultDeliveryFeeInput: e.target.value })}
          />
        </Grid>
      </Section>
    );
  }

  if (moduleKey === "inventory") {
    return (
      <Section
        title="Inventory Settings"
        description="Default stock alert threshold when a variant does not specify its own."
      >
        <Grid columns={{ base: 1, sm: 2 }} gap="4">
          <Input
            label="Default low-stock threshold"
            type="number"
            min={0}
            step={1}
            value={draft.defaultLowStockThreshold}
            placeholder="10"
            disabled={disabled}
            error={fieldErrors["config.defaultLowStockThreshold"]}
            hint="Variants at or below this quantity are flagged as low stock."
            onChange={(e) => onChange({ defaultLowStockThreshold: e.target.value })}
          />
        </Grid>
      </Section>
    );
  }

  if (MODULE_NUMBERING_DEFAULTS[moduleKey]) {
    return (
      <>
        <ModuleNumberingSection
          moduleKey={moduleKey}
          draft={draft}
          disabled={disabled}
          fieldErrors={fieldErrors}
          onChange={onChange}
        />
        {moduleKey === "wallets" && setupScope === "platform" ? (
          <WalletsMoneyRulesSection
            value={draft.moneyRules}
            disabled={disabled}
            onChange={(moneyRules) => onChange({ moneyRules })}
          />
        ) : null}
      </>
    );
  }

  return null;
}
