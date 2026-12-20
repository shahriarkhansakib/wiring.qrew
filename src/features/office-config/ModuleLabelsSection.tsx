"use client";

import React from "react";
import { Grid, Input, Section, Stack } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, type OfficeModuleKey } from "@/contracts";
import { useTerms } from "@/lib/terms";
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
  const t = useTerms();
  const defaults = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;

  return (
    <Section
      title="Labels"
      description={`How this ${t.office} names the module. Leave a field empty to show the default word; clear a field to go back to it. Changes update this ${t.office}'s sidebar and page titles.`}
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

      </Stack>
    </Section>
  );
}
