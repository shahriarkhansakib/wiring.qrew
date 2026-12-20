import { describe, expect, it } from "vitest";
import {
  toStructureWordsDraft,
  toStructureWordsPayload,
  validateStructureWords,
} from "../structure-words-helpers";

describe("structure words helpers", () => {
  describe("happy paths", () => {
    it("round-trips a full pair and drops untouched words", () => {
      const draft = toStructureWordsDraft({ office: { singular: "Branch", plural: "Branches" } });
      expect(draft.office).toEqual({ singular: "Branch", plural: "Branches" });
      expect(draft.tenant).toEqual({ singular: "", plural: "" });
      expect(toStructureWordsPayload(draft)).toEqual({
        office: { singular: "Branch", plural: "Branches" },
      });
    });
  });

  describe("edge cases", () => {
    it("treats a blank pair as the default and trims words", () => {
      const draft = toStructureWordsDraft({});
      expect(toStructureWordsPayload(draft)).toEqual({});
      expect(
        toStructureWordsPayload({
          ...draft,
          member: { singular: "  Agent ", plural: " Agents " },
        })
      ).toEqual({ member: { singular: "Agent", plural: "Agents" } });
    });
  });

  describe("error cases", () => {
    it("rejects a word with only one form", () => {
      const draft = toStructureWordsDraft({});
      const errors = validateStructureWords({
        ...draft,
        office: { singular: "Branch", plural: " " },
      });
      expect(errors.office).toMatch(/both/);
      expect(errors.tenant).toBeUndefined();
    });
  });
});
