import {
  STRUCTURE_TERM_KEYS,
  type StructureTermKey,
  type TenantLabelsDto,
  type TenantTerms,
} from "@/contracts";

export interface StructureWordsDraft {
  readonly tenant: { readonly singular: string; readonly plural: string };
  readonly office: { readonly singular: string; readonly plural: string };
  readonly member: { readonly singular: string; readonly plural: string };
}

export type StructureWordsErrors = Partial<Record<StructureTermKey, string>>;

export function toStructureWordsDraft(terms: TenantTerms): StructureWordsDraft {
  return {
    tenant: { singular: terms.tenant?.singular ?? "", plural: terms.tenant?.plural ?? "" },
    office: { singular: terms.office?.singular ?? "", plural: terms.office?.plural ?? "" },
    member: { singular: terms.member?.singular ?? "", plural: terms.member?.plural ?? "" },
  };
}

/** A word is stored only with both forms; a blank pair returns that word to the default. */
export function validateStructureWords(draft: StructureWordsDraft): StructureWordsErrors {
  const errors: StructureWordsErrors = {};
  for (const key of STRUCTURE_TERM_KEYS) {
    const singular = draft[key].singular.trim();
    const plural = draft[key].plural.trim();
    if ((singular === "") !== (plural === "")) {
      errors[key] = "Enter both the singular and the plural, or leave both empty.";
    }
  }
  return errors;
}

export function toStructureWordsPayload(draft: StructureWordsDraft): TenantTerms {
  const out: TenantTerms = {};
  for (const key of STRUCTURE_TERM_KEYS) {
    const singular = draft[key].singular.trim();
    const plural = draft[key].plural.trim();
    if (singular && plural) out[key] = { singular, plural };
  }
  return out;
}

export function diffStructureWords(prev: TenantLabelsDto, next: TenantLabelsDto): string[] {
  return STRUCTURE_TERM_KEYS.filter(
    (key) =>
      (prev.terms[key]?.singular ?? "") !== (next.terms[key]?.singular ?? "") ||
      (prev.terms[key]?.plural ?? "") !== (next.terms[key]?.plural ?? "")
  ).map((key) => `${key}: ${next.terms[key]?.singular ?? "default"}`);
}
