import { describe, expect, it } from "vitest";
import {
  areFieldDefinitionsUnavailable,
  renderedErrorTargets,
} from "../commerce-field-definitions-helpers";
import {
  buildCreateCustomerPayload,
  buildUpdateCustomerPayload,
} from "../commerce-customers-helpers";

const VALUES = { name: "Rahim", phone: "", email: "" };

describe("field definitions as a secondary read", () => {
  describe("happy paths", () => {
    it("is available when definitions loaded, and field values are sent", () => {
      expect(areFieldDefinitionsUnavailable({ isError: false, data: [] })).toBe(false);
      expect(buildUpdateCustomerPayload({ ...VALUES, fields: { tier: "gold" } })).toMatchObject({
        fields: { tier: "gold" },
      });
    });
  });

  describe("edge cases", () => {
    it("keeps showing cached definitions when a refetch fails", () => {
      expect(areFieldDefinitionsUnavailable({ isError: true, data: [] })).toBe(false);
    });

    it("leaves stored values alone on update and sends none on create", () => {
      expect(buildUpdateCustomerPayload(VALUES)).not.toHaveProperty("fields");
      expect(buildCreateCustomerPayload(VALUES).fields).toEqual({});
    });

    it("drops custom-field error targets so the server message is not swallowed", () => {
      expect(renderedErrorTargets(["name", "fields.*", "variants.*.fields.*"], true)).toEqual([
        "name",
      ]);
    });
  });

  describe("error cases", () => {
    it("is unavailable when the first read failed", () => {
      expect(areFieldDefinitionsUnavailable({ isError: true, data: undefined })).toBe(true);
    });
  });
});
