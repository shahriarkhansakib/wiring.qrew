"use client";

import React from "react";
import { Alert, Grid, Input, Section } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, type OfficeModuleKey } from "@/contracts";
import { hasOnlyNavLabel } from "@/lib/module-labels";
import type { ModuleConfigFormDraft } from "./module-config-helpers";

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
  const defaults = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;

  return (
    <Section
      title="Labels"
      description="Leave any field blank to use the Qrew default label. Changes update sidebars and page titles."
    >
      <Grid columns={{ base: 1, md: 3 }} gap="4">
        <Input
          label="Navigation label"
          value={draft.navLabel}
          placeholder={defaults.nav}
          disabled={disabled}
          error={fieldErrors["config.labels.nav"]}
          onChange={(e) => onChange({ navLabel: e.target.value })}
        />
        {hasOnlyNavLabel(moduleKey) ? null : (
          <>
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
          </>
        )}
      </Grid>
      {hasOnlyNavLabel(moduleKey) ? (
        <Alert
          variant="info"
          title="No other setup yet"
          description={`${defaults.nav} has only a label for now. Its settings will appear here.`}
        />
      ) : null}
    </Section>
  );
}
