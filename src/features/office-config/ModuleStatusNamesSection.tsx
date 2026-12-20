"use client";

import React from "react";
import { Grid, Input, Section, Stack } from "@/components/ui";
import { MODULE_LABEL_DEFAULTS, type OfficeModuleKey } from "@/contracts";
import { ORDER_STATUS_KEYS } from "@/lib/module-labels";
import { useTerms } from "@/lib/terms";
import { formatStatusKeyLabel, type ModuleConfigFormDraft } from "./module-config-helpers";

interface ModuleStatusNamesSectionProps {
  readonly moduleKey: OfficeModuleKey;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

/**
 * Status names of a module (`status.*` label keys). They are saved with the module's other
 * labels, but edited here, on the module's Status page, not on its labels page.
 */
export function ModuleStatusNamesSection({
  moduleKey,
  draft,
  disabled,
  fieldErrors,
  onChange,
}: ModuleStatusNamesSectionProps) {
  const t = useTerms();
  const defaults = MODULE_LABEL_DEFAULTS[moduleKey] as Readonly<Record<string, string>>;

  return (
    <Section
      title="Status names"
      description={`What this ${t.office} calls each status. Leave a field empty to show the default name; clear a field to go back to it.`}
    >
      <Stack gap="4">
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
                  statusLabels: { ...draft.statusLabels, [statusKey]: e.target.value },
                })
              }
            />
          ))}
        </Grid>
      </Stack>
    </Section>
  );
}
