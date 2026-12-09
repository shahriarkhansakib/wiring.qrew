import { describe, expect, it } from "vitest";
import { ApiError } from "@/api";
import { MEMBER_ERROR_CODES, type MemberTaskDto } from "@/contracts";
import {
  computeChecklistStats,
  extractMemberActionError,
  extractMemberTaskFormErrors,
  formatMemberActivityTimestamp,
  getInitialLetter,
  getNextTaskStatus,
  getPriorityBadgeVariant,
} from "../lib/member-helpers";

const SAMPLE_TASKS: MemberTaskDto[] = [
  {
    id: "80d11b1e-dcf2-7f19-9ea2-e05f1056507b",
    userId: "42658f79-c3f1-798d-911d-14be717e9aa9",
    deptId: "e94053bf-f7af-757c-9d11-d46fa446a27b",
    title: "Verify inbound cargo manifests for Berth 4",
    status: "Completed",
    priority: "High",
    dueTime: "11:00 AM",
    category: "Compliance",
  },
  {
    id: "98099288-22c5-7b87-a9a7-1a044b1876b5",
    userId: "42658f79-c3f1-798d-911d-14be717e9aa9",
    deptId: "e94053bf-f7af-757c-9d11-d46fa446a27b",
    title: "Conduct dock gantry crane equipment safety checklist",
    status: "In Progress",
    priority: "Normal",
    dueTime: "02:30 PM",
    category: "Inspection",
  },
];

describe("Member workspace pure helpers", () => {
  describe("happy paths", () => {
    it("computes checklist completion stats accurately", () => {
      expect(computeChecklistStats(SAMPLE_TASKS)).toEqual({
        total: 2,
        completed: 1,
        remaining: 1,
      });
    });

    it("resolves valid next duty statuses", () => {
      expect(getNextTaskStatus("Pending")).toBe("Completed");
      expect(getNextTaskStatus("In Progress")).toBe("Completed");
      expect(getNextTaskStatus("Completed")).toBe("In Progress");
    });

    it("maps task priorities to badge variants and avatar initials", () => {
      expect(getPriorityBadgeVariant("High")).toBe("accent");
      expect(getPriorityBadgeVariant("Normal")).toBe("info");
      expect(getPriorityBadgeVariant("Low")).toBe("neutral");
      expect(getInitialLetter("Nusrat Jahan")).toBe("N");
    });

    it("formats ISO 8601 activity timestamps relative to now", () => {
      const now = new Date(2026, 11, 9, 14, 0, 0, 0);
      const todayIso = new Date(2026, 11, 9, 7, 54, 0, 0).toISOString();
      const yesterdayIso = new Date(2026, 11, 8, 15, 15, 0, 0).toISOString();
      const olderIso = new Date(2026, 9, 18, 9, 5, 0, 0).toISOString();

      expect(formatMemberActivityTimestamp(todayIso, now)).toBe("Today, 07:54 AM");
      expect(formatMemberActivityTimestamp(yesterdayIso, now)).toBe("Yesterday, 03:15 PM");
      expect(formatMemberActivityTimestamp(olderIso, now)).toBe("Oct 18, 2026, 09:05 AM");
    });
  });

  describe("edge cases", () => {
    it("handles empty task lists, single items, and many items cleanly", () => {
      expect(computeChecklistStats([])).toEqual({ total: 0, completed: 0, remaining: 0 });
      expect(computeChecklistStats([SAMPLE_TASKS[0]])).toEqual({
        total: 1,
        completed: 1,
        remaining: 0,
      });
      const manyTasks = Array.from({ length: 30 }, (_, idx) => ({
        ...SAMPLE_TASKS[1],
        id: `task-${idx}`,
        status: idx % 3 === 0 ? ("Completed" as const) : ("Pending" as const),
      }));
      expect(computeChecklistStats(manyTasks)).toEqual({
        total: 30,
        completed: 10,
        remaining: 20,
      });
    });

    it("extracts avatar initials safely from blank strings, spaces, Bangla text, and emoji", () => {
      expect(getInitialLetter("")).toBe("?");
      expect(getInitialLetter("   ")).toBe("?");
      expect(getInitialLetter("  নুসরাত জাহান")).toBe("ন");
      expect(getInitialLetter("🚢 Harbor Desk")).toBe("🚢");
    });

    it("handles midnight boundary, noon/midnight clock labels, and invalid timestamps", () => {
      const justPastMidnight = new Date(2026, 11, 9, 0, 5, 0, 0);
      const lateYesterday = new Date(2026, 11, 8, 23, 55, 0, 0).toISOString();
      const noonToday = new Date(2026, 11, 9, 12, 0, 0, 0).toISOString();
      const midnightToday = new Date(2026, 11, 9, 0, 0, 0, 0).toISOString();

      expect(formatMemberActivityTimestamp(lateYesterday, justPastMidnight)).toBe(
        "Yesterday, 11:55 PM",
      );
      expect(formatMemberActivityTimestamp(noonToday, justPastMidnight)).toBe("Today, 12:00 PM");
      expect(formatMemberActivityTimestamp(midnightToday, justPastMidnight)).toBe("Today, 12:00 AM");
      expect(formatMemberActivityTimestamp("", justPastMidnight)).toBe("—");
      expect(formatMemberActivityTimestamp("not-a-timestamp", justPastMidnight)).toBe("—");
    });
  });

  describe("error cases", () => {
    it("maps 422 VALIDATION_ERROR field details cleanly and suppresses redundant form alert", () => {
      const apiErr = new ApiError({
        status: 422,
        code: MEMBER_ERROR_CODES.validationError,
        message: "Invalid member task payload",
        details: [
          { field: "title", message: "Duty description is required." },
          { field: "dueTime", message: "Due time is required." },
        ],
        requestId: "req_1",
      });

      expect(extractMemberTaskFormErrors(apiErr)).toEqual({
        fieldErrors: {
          title: "Duty description is required.",
          dueTime: "Due time is required.",
        },
        formError: null,
        isNotFound: false,
      });
    });

    it("maps 409 conflicts to both matching field detail and form-level error alert", () => {
      const conflictErr = new ApiError({
        status: 409,
        code: MEMBER_ERROR_CODES.taskDuplicate,
        message: "An active duty with this title already exists.",
        details: [{ field: "title", message: "An active duty with this description already exists" }],
        requestId: "req_2",
      });

      expect(extractMemberTaskFormErrors(conflictErr)).toEqual({
        fieldErrors: { title: "An active duty with this description already exists" },
        formError: "An active duty with this title already exists.",
        isNotFound: false,
      });
    });

    it("flags 404, 403, 500, and non-ApiError values cleanly", () => {
      const notFoundErr = new ApiError({
        status: 404,
        code: MEMBER_ERROR_CODES.taskNotFound,
        message: "Member duty not found",
        requestId: "req_3",
      });
      expect(extractMemberTaskFormErrors(notFoundErr).isNotFound).toBe(true);
      expect(extractMemberActionError(notFoundErr)).toEqual({
        message: "Member duty not found",
        isForbidden: false,
        isConflict: false,
        isNotFound: true,
      });

      const forbiddenErr = new ApiError({
        status: 403,
        code: "FORBIDDEN",
        message: "Forbidden",
        requestId: "req_4",
      });
      expect(extractMemberActionError(forbiddenErr)?.isForbidden).toBe(true);

      const serverErr = new ApiError({
        status: 500,
        code: "INTERNAL_ERROR",
        message: "An internal error occurred",
        requestId: "req_5",
      });
      expect(extractMemberActionError(serverErr)).toEqual({
        message: "An internal error occurred",
        isForbidden: false,
        isConflict: false,
        isNotFound: false,
      });

      expect(extractMemberTaskFormErrors(null)).toEqual({
        fieldErrors: {},
        formError: null,
        isNotFound: false,
      });
      expect(extractMemberActionError("unexpected")).toEqual({
        message: "Request failed.",
        isForbidden: false,
        isConflict: false,
        isNotFound: false,
      });
    });
  });
});
