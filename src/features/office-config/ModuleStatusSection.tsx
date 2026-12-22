"use client";

import React from "react";
import { Grid, Input, Section } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, type OfficeModuleKey } from "@/contracts";
import { ORDER_STATUS_KEYS } from "@/lib/module-labels";
import { useTerms } from "@/lib/terms";
import { formatStatusKeyLabel, type ModuleConfigFormDraft } from "./module-config-helpers";

interface ModuleStatusSectionProps {
  readonly moduleKey: OfficeModuleKey;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

export function ModuleStatusSection({
  moduleKey,
  draft,
  disabled,
  fieldErrors,
  onChange,
}: ModuleStatusSectionProps) {
  const t = useTerms();
  if (moduleKey !== "orders") return null;
  const defaults = MODULE_LABEL_DEFAULTS.orders as Readonly<Record<string, string>>;

  return (
    <Section
      title="Status Names"
      description={`Customize display names for order statuses in this ${t.office}. Leave blank to use Qrew defaults.`}
    >
      <Grid columns={{ base: 1, sm: 2, md: 3 }} gap="4">
        {ORDER_STATUS_KEYS.map((statusKey) => (
          <Input
            key={statusKey}
            label={formatStatusKeyLabel(statusKey)}
            value={draft.statusLabels[statusKey] ?? ""}
            placeholder={defaults[statusKey] ?? ""}
            disabled={disabled}
            error={fieldErrors[`config.labels.${statusKey}`]}
            onChange={(e) =>
              onChange({
                statusLabels: {
                  ...draft.statusLabels,
                  [statusKey]: e.target.value,
                },
              })
            }
          />
        ))}
      </Grid>
    </Section>
  );
}
