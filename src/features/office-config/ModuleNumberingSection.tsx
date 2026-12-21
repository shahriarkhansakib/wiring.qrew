"use client";

import React from "react";
import { NumberFormatField } from "@/components/number-format";
import { Section } from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { MODULE_NUMBERING_DEFAULTS } from "@/lib/module-labels";
import type { ModuleConfigFormDraft } from "./module-config-helpers";

interface ModuleNumberingSectionProps {
  readonly moduleKey: OfficeModuleKey;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

export function ModuleNumberingSection({
  moduleKey,
  draft,
  disabled,
  fieldErrors,
  onChange,
}: ModuleNumberingSectionProps) {
  const meta = MODULE_NUMBERING_DEFAULTS[moduleKey];
  if (!meta) return null;

  return (
    <Section
      title={meta.sectionTitle}
      description="A new format applies from the next number and does not restart the sequence."
    >
      <NumberFormatField
        value={{
          format: draft.numberingFormat,
          prefix: draft.numberingPrefix,
          resetPeriod: draft.numberingResetPeriod,
        }}
        defaultFormat={meta.defaultFormat}
        prefixFallbackFormat={meta.prefixFallbackFormat}
        allowFileNo={false}
        disabled={disabled}
        errors={{
          format: fieldErrors["config.numbering.format"] ?? fieldErrors["config.numbering"],
          prefix: fieldErrors["config.numbering.prefix"],
          resetPeriod: fieldErrors["config.numbering.resetPeriod"],
        }}
        onChange={(next) =>
          onChange({
            numberingFormat: next.format,
            numberingPrefix: next.prefix,
            numberingResetPeriod: next.resetPeriod,
          })
        }
      />
    </Section>
  );
}
