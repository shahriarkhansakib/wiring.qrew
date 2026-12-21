import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { FieldDefinitionDto, FileWorkflowDto } from "@/contracts";
import {
  formatLinkedRecordCountNote,
  getAllowedTargetStages,
  getFileLifecycleBadge,
  getRequiredFieldDefinitionsForStage,
  getRequiredFieldKeysForStage,
  isOpsFieldFilled,
  mapOpsFileApiError,
  pickAllowedFieldValues,
} from "../ops-files-helpers";

const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a00";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a01";
const STAGE_A = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a10";
const STAGE_B = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a11";
const STAGE_C = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a12";
const NOW = "2026-03-01T10:00:00.000Z";

const WORKFLOW: FileWorkflowDto = {
  stages: [
    {
      id: STAGE_B,
      tenantId: TENANT_ID,
      officeId: OFFICE_ID,
      key: "review",
      name: "Review",
      color: "#D97706",
      position: 2,
      retiredAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: STAGE_A,
      tenantId: TENANT_ID,
      officeId: OFFICE_ID,
      key: "intake",
      name: "Intake",
      color: "#2563EB",
      position: 0,
      retiredAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: STAGE_C,
      tenantId: TENANT_ID,
      officeId: OFFICE_ID,
      key: "retired_stage",
      name: "Retired",
      color: null,
      position: 1,
      retiredAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
  transitions: [
    { id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a20", fromStageId: STAGE_A, toStageId: STAGE_B, createdAt: NOW },
    { id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a21", fromStageId: STAGE_A, toStageId: STAGE_C, createdAt: NOW },
  ],
  requiredFields: [
    { id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a30", stageId: STAGE_B, fieldKey: "reference_code", createdAt: NOW },
  ],
};

const FIELD_DEFS: FieldDefinitionDto[] = [
  {
    id: "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a40",
    tenantId: TENANT_ID,
    officeId: OFFICE_ID,
    entity: "file",
    key: "reference_code",
    label: "Reference Code",
    type: "text",
    required: false,
    options: [],
    sortOrder: 10,
    retiredAt: null,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

describe("ops-files-helpers", () => {
  describe("happy paths", () => {
    it("returns active allowed target stages and required field definitions for a stage", () => {
      const targets = getAllowedTargetStages(STAGE_A, WORKFLOW);
      expect(targets.map((s) => s.id)).toEqual([STAGE_B]);

      expect(getRequiredFieldKeysForStage(STAGE_B, WORKFLOW)).toEqual(["reference_code"]);
      const defs = getRequiredFieldDefinitionsForStage(STAGE_B, WORKFLOW, FIELD_DEFS);
      expect(defs).toHaveLength(1);
      expect(defs[0]?.required).toBe(true);
    });

    it("formats lifecycle badges for open, completed, cancelled, and archived files", () => {
      expect(getFileLifecycleBadge({ lifecycle: "open", archivedAt: null })).toEqual({
        label: "Open",
        variant: "info",
      });
      expect(getFileLifecycleBadge({ lifecycle: "completed", archivedAt: null })).toEqual({
        label: "Completed",
        variant: "success",
      });
      expect(getFileLifecycleBadge({ lifecycle: "cancelled", archivedAt: null })).toEqual({
        label: "Cancelled",
        variant: "danger",
      });
      expect(getFileLifecycleBadge({ lifecycle: "completed", archivedAt: NOW })).toEqual({
        label: "Archived",
        variant: "neutral",
      });
    });

    it("filters custom fields to allowed keys and formats linked record count notes", () => {
      expect(
        pickAllowedFieldValues({ priority: "Express", retired_key: "old", reference_code: "R1" }, [
          "reference_code",
        ])
      ).toEqual({ reference_code: "R1" });
      expect(formatLinkedRecordCountNote(20, 35, "expenses")).toBe(
        "Showing 20 of 35 linked expenses."
      );
      expect(formatLinkedRecordCountNote(10, 10, "expenses")).toBeNull();
    });
  });

  describe("edge cases", () => {
    it("treats 0 and false as filled while rejecting null, undefined, blank strings, and empty arrays", () => {
      expect(isOpsFieldFilled(0)).toBe(true);
      expect(isOpsFieldFilled(false)).toBe(true);
      expect(isOpsFieldFilled("REF-1")).toBe(true);
      expect(isOpsFieldFilled(["a"])).toBe(true);

      expect(isOpsFieldFilled(undefined)).toBe(false);
      expect(isOpsFieldFilled(null)).toBe(false);
      expect(isOpsFieldFilled("   ")).toBe(false);
      expect(isOpsFieldFilled([])).toBe(false);
    });

    it("returns empty arrays when workflow is undefined", () => {
      expect(getAllowedTargetStages(STAGE_A, undefined)).toEqual([]);
      expect(getRequiredFieldKeysForStage(STAGE_B, undefined)).toEqual([]);
    });
  });

  describe("error cases", () => {
    it("maps 422 REQUIRED_FOR_STAGE bare keys to both bare and fields.<key> entries, and suppresses 401 form errors", () => {
      const err422 = new ApiError({
        status: 422,
        code: "VALIDATION_ERROR",
        message: "Missing required fields for stage: reference_code",
        details: [
          {
            field: "reference_code",
            message: "Reference Code (reference_code) is required for this stage",
            code: "REQUIRED_FOR_STAGE",
          },
        ],
      });
      const mapped = mapOpsFileApiError(err422, "Fallback");
      expect(mapped.fieldErrors.reference_code).toContain("required for this stage");
      expect(mapped.fieldErrors["fields.reference_code"]).toContain("required for this stage");

      const err401 = new ApiError({ status: 401, code: "UNAUTHORIZED", message: "Auth required" });
      expect(mapOpsFileApiError(err401, "Fallback")).toEqual({ formError: null, fieldErrors: {} });
    });
  });
});
