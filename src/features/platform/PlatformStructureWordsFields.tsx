"use client";

import React from "react";
import { Grid, Input, Stack } from "@/components/ui";
import {
  STRUCTURE_TERM_DEFAULTS,
  STRUCTURE_TERM_KEYS,
  type StructureTermKey,
} from "@/contracts";
import { useTerms } from "@/lib/terms";
import type { StructureTermsDraft } from "./platform-tenant-labels-helpers";
import styles from "./PlatformModuleConfigView.module.css";

interface PlatformStructureWordsFieldsProps {
  readonly termsDraft: StructureTermsDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  readonly onChange: (key: StructureTermKey, field: "singular" | "plural", value: string) => void;
}

export function PlatformStructureWordsFields({
  termsDraft,
  disabled,
  fieldErrors,
  onChange,
}: PlatformStructureWordsFieldsProps) {
  const t = useTerms();

  const labelForKey: Readonly<Record<StructureTermKey, string>> = {
    tenant: t.Tenant,
    office: t.Office,
    member: t.Member,
  };

  return (
    <Stack gap="3">
      <div className={styles.settingInfo}>
        <span className={styles.settingTitle}>Structure Words</span>
        <p className={styles.settingDescription}>
          {`Rename ${t.Tenant}, ${t.Office}, and ${t.Member} across this ${t.tenant}'s interfaces and configuration pages. Platform screens always keep the canonical words.`}
        </p>
      </div>

      <Stack gap="3">
        {STRUCTURE_TERM_KEYS.map((key) => {
          const def = STRUCTURE_TERM_DEFAULTS[key];
          const wordLabel = labelForKey[key];
          return (
            <Grid key={key} columns={{ base: 1, md: 2 }} gap="3">
              <Input
                label={`${wordLabel} (singular)`}
                value={termsDraft[key].singular}
                placeholder={def.singular}
                disabled={disabled}
                error={fieldErrors[`terms.${key}.singular`]}
                onChange={(e) => onChange(key, "singular", e.target.value)}
              />
              <Input
                label={`${wordLabel} (plural)`}
                value={termsDraft[key].plural}
                placeholder={def.plural}
                disabled={disabled}
                error={fieldErrors[`terms.${key}.plural`]}
                onChange={(e) => onChange(key, "plural", e.target.value)}
              />
            </Grid>
          );
        })}
      </Stack>
    </Stack>
  );
}
