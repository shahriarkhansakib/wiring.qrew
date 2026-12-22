import {
  MODULE_LABEL_DEFAULTS,
  STRUCTURE_TERM_DEFAULTS,
  STRUCTURE_TERM_KEYS,
  type OfficeModuleKey,
  type StructureTermKey,
  type TenantLabelsDto,
  type TenantLabelsMap,
  type TenantTerms,
} from "@/contracts";
import { CONFIGURABLE_FEATURE_MODULES } from "@/lib/module-labels";

export type ModuleLabelDraftMap = Partial<
  Record<OfficeModuleKey, { nav?: string; singular?: string; plural?: string }>
>;

export type StructureTermsDraft = Record<
  StructureTermKey,
  { readonly singular: string; readonly plural: string }
>;

export interface TenantLabelsFormDraft {
  readonly labels: ModuleLabelDraftMap;
  readonly terms: StructureTermsDraft;
}

export function toModuleDraft(labels: TenantLabelsMap): ModuleLabelDraftMap {
  const out: ModuleLabelDraftMap = {};
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const entry = labels[key];
    if (entry) {
      out[key] = {
        nav: entry.nav ?? "",
        singular: entry.singular ?? "",
        plural: entry.plural ?? "",
      };
    }
  }
  return out;
}

export function toStructureTermsDraft(terms: TenantTerms | undefined): StructureTermsDraft {
  return {
    tenant: {
      singular: terms?.tenant?.singular ?? "",
      plural: terms?.tenant?.plural ?? "",
    },
    office: {
      singular: terms?.office?.singular ?? "",
      plural: terms?.office?.plural ?? "",
    },
    member: {
      singular: terms?.member?.singular ?? "",
      plural: terms?.member?.plural ?? "",
    },
  };
}

export function toTenantLabelsFormDraft(dto: TenantLabelsDto): TenantLabelsFormDraft {
  return {
    labels: toModuleDraft(dto.labels),
    terms: toStructureTermsDraft(dto.terms),
  };
}

export function toModuleLabelsPayload(draft: ModuleLabelDraftMap): TenantLabelsMap {
  const out: Record<string, Record<string, string>> = {};
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const entry = draft[key];
    if (!entry) continue;
    const cleaned: Record<string, string> = {};
    if (entry.nav?.trim()) cleaned.nav = entry.nav.trim();
    if (entry.singular?.trim()) cleaned.singular = entry.singular.trim();
    if (entry.plural?.trim()) cleaned.plural = entry.plural.trim();
    if (Object.keys(cleaned).length > 0) out[key] = cleaned;
  }
  return out as TenantLabelsMap;
}

export function validateStructureTermsDraft(
  draft: StructureTermsDraft
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of STRUCTURE_TERM_KEYS) {
    const s = draft[key].singular.trim();
    const p = draft[key].plural.trim();
    if ((s.length > 0 && p.length === 0) || (s.length === 0 && p.length > 0)) {
      const msg = "Enter both singular and plural, or clear both to use defaults";
      if (!s) errors[`terms.${key}.singular`] = msg;
      if (!p) errors[`terms.${key}.plural`] = msg;
    }
  }
  return errors;
}

export function toStructureTermsPayload(draft: StructureTermsDraft): TenantTerms {
  const out: TenantTerms = {};
  for (const key of STRUCTURE_TERM_KEYS) {
    const s = draft[key].singular.trim();
    const p = draft[key].plural.trim();
    if (s && p) {
      out[key] = { singular: s, plural: p };
    }
  }
  return out;
}

export function diffTenantLabelsAndTerms(prev: TenantLabelsDto, next: TenantLabelsDto): string[] {
  const diffs: string[] = [];
  for (const key of CONFIGURABLE_FEATURE_MODULES) {
    const a = prev.labels[key];
    const b = next.labels[key];
    if (
      (a?.nav ?? "") !== (b?.nav ?? "") ||
      (a?.singular ?? "") !== (b?.singular ?? "") ||
      (a?.plural ?? "") !== (b?.plural ?? "")
    ) {
      const def = MODULE_LABEL_DEFAULTS[key] as Readonly<Record<string, string>>;
      diffs.push(`${def.nav} (${b?.nav ?? def.nav})`);
    }
  }
  for (const key of STRUCTURE_TERM_KEYS) {
    const a = prev.terms[key];
    const b = next.terms[key];
    if ((a?.singular ?? "") !== (b?.singular ?? "") || (a?.plural ?? "") !== (b?.plural ?? "")) {
      const def = STRUCTURE_TERM_DEFAULTS[key];
      diffs.push(
        `${def.singular} (${b ? `${b.singular}/${b.plural}` : `${def.singular}/${def.plural}`})`
      );
    }
  }
  return diffs;
}
