import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import type { FileStageDto } from "@/contracts";
import {
  buildTransitionSet,
  mapWorkflowConfigApiError,
  reorderStageIdsByOffset,
  slugifyFileStageKey,
  toggleFieldKey,
  toggleTransitionPair,
} from "../file-workflow-config-helpers";

const NOW = "2026-03-01T10:00:00.000Z";
const TENANT_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a00";
const OFFICE_ID = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a01";
const S1 = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a10";
const S2 = "0195a1b2-3c4d-7e8f-9a0b-1c2d3e4f5a11";

const STAGES: FileStageDto[] = [
  { id: S1, tenantId: TENANT_ID, officeId: OFFICE_ID, key: "intake", name: "Intake", color: null, position: 0, retiredAt: null, createdAt: NOW, updatedAt: NOW },
  { id: S2, tenantId: TENANT_ID, officeId: OFFICE_ID, key: "review", name: "Review", color: null, position: 1, retiredAt: null, createdAt: NOW, updatedAt: NOW },
];

describe("file-workflow-config-helpers", () => {
  describe("happy paths", () => {
    it("slugifies stage names, reorders stages, and toggles transitions & required fields", () => {
      expect(slugifyFileStageKey("Customs Review 1")).toBe("customs_review_1");
      expect(reorderStageIdsByOffset(STAGES, S2, -1)).toEqual([S2, S1]);

      const set = buildTransitionSet([{ fromStageId: S1, toStageId: S2 }]);
      expect(set.has(`${S1}:${S2}`)).toBe(true);
      const toggledOff = toggleTransitionPair(set, S1, S2);
      expect(toggledOff.has(`${S1}:${S2}`)).toBe(false);

      expect(toggleFieldKey(["a"], "b")).toEqual(["a", "b"]);
      expect(toggleFieldKey(["a", "b"], "a")).toEqual(["b"]);
    });
  });

  describe("edge cases", () => {
    it("returns null when moving out of bounds and ignores self-transitions", () => {
      expect(reorderStageIdsByOffset(STAGES, S1, -1)).toBeNull();
      expect(reorderStageIdsByOffset(STAGES, S2, 1)).toBeNull();

      const set = buildTransitionSet([]);
      expect(toggleTransitionPair(set, S1, S1).size).toBe(0);
    });
  });

  describe("error cases", () => {
    it("maps 409 DUPLICATE_STAGE_KEY onto the key field and surfaces 409 STAGE_IN_USE", () => {
      const dup = new ApiError({
        status: 409,
        code: "DUPLICATE_STAGE_KEY",
        message: "Stage key already exists",
      });
      expect(mapWorkflowConfigApiError(dup, "Fallback").fieldErrors.key).toBe(
        "Stage key already exists"
      );

      const inUse = new ApiError({
        status: 409,
        code: "STAGE_IN_USE",
        message: "Cannot retire a stage that still has open files",
      });
      expect(mapWorkflowConfigApiError(inUse, "Fallback").formError).toBe(
        "Cannot retire a stage that still has open files"
      );
    });
  });
});
