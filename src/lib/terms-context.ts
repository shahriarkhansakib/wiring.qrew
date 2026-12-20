"use client";

import { createContext, useContext } from "react";
import {
  MODULE_LABEL_DEFAULTS,
  type EffectiveOfficeLabelsDto,
  type OfficeModuleKey,
  type TenantInterfaceLabelsDto,
} from "@/contracts";
import { getModuleLabelEntry, type ResolvedModuleLabelEntry } from "./module-labels";
import { buildTerms, terms, type TermOverrides, type TermsDictionary } from "./terms-core";

export interface EffectiveLabelsContextValue {
  readonly dictionary: TermsDictionary;
  readonly moduleLabels: Readonly<Partial<Record<OfficeModuleKey, Readonly<Record<string, string>>>>>;
  readonly effectiveLabelsDto: EffectiveOfficeLabelsDto | null;
  readonly tenantLabelsDto: TenantInterfaceLabelsDto | null;
}

export const DEFAULT_EFFECTIVE_LABELS_CONTEXT: EffectiveLabelsContextValue = {
  dictionary: terms,
  moduleLabels: MODULE_LABEL_DEFAULTS,
  effectiveLabelsDto: null,
  tenantLabelsDto: null,
};

export const TermsContext = createContext<EffectiveLabelsContextValue>(
  DEFAULT_EFFECTIVE_LABELS_CONTEXT
);

/**
 * Hook returning the active terms dictionary for UI components.
 * Reads tenant/office label overrides from `TermsProvider` when mounted.
 */
export function useTerms(overrides?: TermOverrides): TermsDictionary {
  const ctx = useContext(TermsContext);
  if (!overrides) return ctx.dictionary;
  return buildTerms({
    tenant: overrides.tenant ?? ctx.dictionary.tenant,
    tenants: overrides.tenants ?? ctx.dictionary.tenants,
    office: overrides.office ?? ctx.dictionary.office,
    offices: overrides.offices ?? ctx.dictionary.offices,
    member: overrides.member ?? ctx.dictionary.member,
    members: overrides.members ?? ctx.dictionary.members,
  });
}

export function useModuleLabel(moduleKey: OfficeModuleKey): ResolvedModuleLabelEntry {
  const ctx = useContext(TermsContext);
  return getModuleLabelEntry(ctx.moduleLabels, moduleKey);
}

export function useEffectiveLabels(): EffectiveLabelsContextValue {
  return useContext(TermsContext);
}
