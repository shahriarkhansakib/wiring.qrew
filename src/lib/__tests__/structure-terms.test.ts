import { describe, expect, it } from "vitest";
import { STRUCTURE_TERM_DEFAULTS, type EffectiveTerms } from "@/contracts";
import { buildStructureDictionary, structureTermsToOverrides } from "../structure-terms";
import { DEFAULT_TERMS } from "../terms";

const defaults: EffectiveTerms = { ...STRUCTURE_TERM_DEFAULTS };

describe("structure terms to dictionary", () => {
  describe("happy paths", () => {
    it("turns Office -> Branch/Branches into the dictionary words and keeps the rest", () => {
      const dict = buildStructureDictionary({
        ...defaults,
        office: { singular: "Branch", plural: "Branches" },
      });
      expect(dict.office).toBe("branch");
      expect(dict.offices).toBe("branches");
      expect(dict.Offices).toBe("Branches");
      expect(dict.member).toBe(DEFAULT_TERMS.member);
      expect(dict.tenants).toBe(DEFAULT_TERMS.tenants);
    });
  });

  describe("edge cases", () => {
    it("returns no overrides for the canonical words or no terms at all", () => {
      expect(structureTermsToOverrides(defaults)).toEqual({});
      expect(structureTermsToOverrides(undefined)).toEqual({});
    });

    it("keeps acronyms and multi-word names as typed", () => {
      const overrides = structureTermsToOverrides({
        ...defaults,
        office: { singular: "HQ", plural: "HQs" },
        member: { singular: "Team Member", plural: "Team Members" },
      });
      expect(overrides).toMatchObject({
        office: "HQ",
        offices: "HQs",
        member: "Team Member",
        members: "Team Members",
      });
    });

    it("overrides only the form that differs", () => {
      const overrides = structureTermsToOverrides({
        ...defaults,
        member: { singular: "Member", plural: "People" },
      });
      expect(overrides).toEqual({ members: "people" });
    });
  });

  describe("error cases", () => {
    it("does not throw on an empty word and leaves the default for it", () => {
      const dict = buildStructureDictionary({
        ...defaults,
        office: { singular: "", plural: "" } as never,
      });
      expect(dict.office).toBe(DEFAULT_TERMS.office);
    });
  });
});
