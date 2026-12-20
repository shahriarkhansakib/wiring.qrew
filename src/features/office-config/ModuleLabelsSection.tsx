"use client";

import React from "react";
import { Grid, Input, Section, Stack } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, type OfficeModuleKey } from "@/contracts";
import { ORDER_STATUS_KEYS } from "@/lib/module-labels";
import { useTerms } from "@/lib/terms";
import { formatStatusKeyLabel, type ModuleConfigFormDraft } from "./module-config-helpers";
import styles from "./OfficeModuleConfigView.module.css";

interface ModuleLabelsSectionProps {
  readonly moduleKey: OfficeModuleKey;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

export function ModuleLabelsSection({
  moduleKey,
  draft,
  disabled,
  fieldErrors,
  onChange,
}: ModuleLabelsSectionProps) {
  const t = useTerms();
  const defaults = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;
  const showStatusLabels = moduleKey === "orders";

  return (
    <Section
      title="Labels"
      description={`Leave any field blank to inherit the ${t.tenant} or Qrew default label. Changes update sidebars and page titles.`}
    >
      <Stack gap="4">
        <Grid columns={{ base: 1, md: 3 }} gap="4">
          <Input
            label="Navigation label"
            value={draft.navLabel}
            placeholder={defaults.nav}
            disabled={disabled}
            error={fieldErrors["config.labels.nav"]}
            onChange={(e) => onChange({ navLabel: e.target.value })}
          />
          <Input
            label="Singular noun"
            value={draft.singular}
            placeholder={defaults.singular ?? defaults.nav}
            disabled={disabled}
            error={fieldErrors["config.labels.singular"]}
            onChange={(e) => onChange({ singular: e.target.value })}
          />
          <Input
            label="Plural noun"
            value={draft.plural}
            placeholder={defaults.plural ?? defaults.nav}
            disabled={disabled}
            error={fieldErrors["config.labels.plural"]}
            onChange={(e) => onChange({ plural: e.target.value })}
          />
        </Grid>

        {showStatusLabels ? (
          <Stack gap="2">
            <span className={styles.subSectionLabel}>Status labels</span>
            <Grid columns={{ base: 1, sm: 2, md: 3 }} gap="3">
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
          </Stack>
        ) : null}
      </Stack>
    </Section>
  );
}
