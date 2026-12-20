"use client";

import Link from "next/link";
import React from "react";
import type { ModuleConfigContextMode } from "@/api";
import { Section } from "@/components/ui";
import type { OfficeModuleKey } from "@/contracts";
import { MODULE_STATUS_VIEW_BY_KEY } from "@/lib/module-labels";
import type { ModuleConfigFormDraft } from "./module-config-helpers";
import { ModuleLabelsSection } from "./ModuleLabelsSection";
import { ModuleSettingsSection } from "./ModuleSettingsSection";
import { ModuleStatusNamesSection } from "./ModuleStatusNamesSection";

interface ModuleConfigSectionsProps {
  readonly moduleKey: OfficeModuleKey;
  readonly page: "settings" | "statuses";
  readonly context: ModuleConfigContextMode;
  readonly currencyCode: string;
  readonly draft: ModuleConfigFormDraft;
  readonly disabled: boolean;
  readonly fieldErrors: Record<string, string>;
  /** Link to the module's Status page; null when there is none to link to. */
  readonly statusPageHref: string | null;
  readonly effectiveSingular: string;
  readonly onChange: (patch: Partial<ModuleConfigFormDraft>) => void;
}

/** The form sections of a module config page: its labels and settings, or its Status page. */
export function ModuleConfigSections({
  moduleKey,
  page,
  context,
  currencyCode,
  draft,
  disabled,
  fieldErrors,
  statusPageHref,
  effectiveSingular,
  onChange,
}: ModuleConfigSectionsProps) {
  const statusNames = (
    <ModuleStatusNamesSection
      moduleKey={moduleKey}
      draft={draft}
      disabled={disabled}
      fieldErrors={fieldErrors}
      onChange={onChange}
    />
  );

  if (page === "statuses") return statusNames;

  // The platform config page has no separate Status page, so it shows the status names inline.
  const showStatusNamesInline = moduleKey in MODULE_STATUS_VIEW_BY_KEY && context === "platform";

  return (
    <>
      <ModuleLabelsSection
        moduleKey={moduleKey}
        draft={draft}
        disabled={disabled}
        fieldErrors={fieldErrors}
        onChange={onChange}
      />
      {showStatusNamesInline ? statusNames : null}
      <ModuleSettingsSection
        moduleKey={moduleKey}
        currencyCode={currencyCode}
        draft={draft}
        disabled={disabled}
        fieldErrors={fieldErrors}
        onChange={onChange}
      />
      {statusPageHref ? (
        <Section
          title="Status names"
          description={`Status names are edited on the ${effectiveSingular} Statuses page.`}
        >
          <Link href={statusPageHref}>{effectiveSingular} Statuses</Link>
        </Section>
      ) : null}
    </>
  );
}
