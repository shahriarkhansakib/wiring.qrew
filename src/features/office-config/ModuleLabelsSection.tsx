"use client";

import React from "react";
import { Grid, Input, Section, Stack } from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { DEFAULT_MODULE_LABELS, MODULE_STATUS_DEFAULTS } from "@/lib/module-labels";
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
  const defaults = DEFAULT_MODULE_LABELS[moduleKey];
  const statusDefaults = MODULE_STATUS_DEFAULTS[moduleKey] ?? {};
  const statusKeys = Object.keys(statusDefaults);

  return (
    <Section
      title="Labels"
      description="Leave any field blank to inherit the default label. Changes update sidebars and page titles."
    >
      <Stack gap="4">
        <Grid columns={{ base: 1, md: 3 }} gap="4">
          <Input
            label="Navigation label"
            value={draft.navLabel}
            placeholder={defaults.navLabel}
            disabled={disabled}
            error={fieldErrors["labels.navLabel"]}
            onChange={(e) => onChange({ navLabel: e.target.value })}
          />
          <Input
            label="Singular noun"
            value={draft.singular}
            placeholder={defaults.singular}
            disabled={disabled}
            error={fieldErrors["labels.singular"]}
            onChange={(e) => onChange({ singular: e.target.value })}
          />
          <Input
            label="Plural noun"
            value={draft.plural}
            placeholder={defaults.plural}
            disabled={disabled}
            error={fieldErrors["labels.plural"]}
            onChange={(e) => onChange({ plural: e.target.value })}
          />
        </Grid>

        {statusKeys.length > 0 ? (
          <Stack gap="2">
            <span className={styles.subSectionLabel}>Status labels</span>
            <Grid columns={{ base: 1, sm: 2, md: 3 }} gap="3">
              {statusKeys.map((statusKey) => (
                <Input
                  key={statusKey}
                  label={formatStatusKeyLabel(statusKey)}
                  value={draft.statusLabels[statusKey] ?? ""}
                  placeholder={statusDefaults[statusKey]}
                  disabled={disabled}
                  error={fieldErrors[`labels.statusLabels.${statusKey}`]}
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
