import { STRUCTURE_TERM_DEFAULTS, type EffectiveTerms, type StructureTermKey } from "@/contracts";
import { buildTerms, type TermOverrides, type TermsDictionary } from "./terms-core";

const KEYS: readonly StructureTermKey[] = ["tenant", "office", "member"];

/**
 * Lowercases a plain capitalised word ("Branch" -> "branch") so it reads right mid-sentence.
 * Anything else ("HQ", "Back Office") is kept as the admin typed it, so it stays capitalised
 * mid-sentence.
 */
function toSentenceCase(value: string): string {
  return /^[A-Z][a-z]*$/.test(value) ? value.toLowerCase() : value;
}

/**
 * Turns Qrew's effective structure words (`terms` in the labels responses) into dictionary
 * overrides. A word that equals the canonical default is left out so the dictionary keeps its
 * own lowercase defaults.
 */
export function structureTermsToOverrides(effective: EffectiveTerms | undefined): TermOverrides {
  const overrides: TermOverrides = {};
  if (!effective) return overrides;
  for (const key of KEYS) {
    const word = effective[key];
    const canonical = STRUCTURE_TERM_DEFAULTS[key];
    if (word.singular !== canonical.singular) {
      overrides[key] = toSentenceCase(word.singular);
    }
    if (word.plural !== canonical.plural) {
      overrides[key === "tenant" ? "tenants" : key === "office" ? "offices" : "members"] =
        toSentenceCase(word.plural);
    }
  }
  return overrides;
}

export function buildStructureDictionary(effective: EffectiveTerms | undefined): TermsDictionary {
  return buildTerms(structureTermsToOverrides(effective));
}
