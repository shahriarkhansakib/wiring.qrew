import { isApiError } from "@/api";
import type { BadgeVariant } from "@/components/ui";
import type {
  MemberTaskDto,
  MemberTaskPriority,
  MemberTaskStatus,
} from "@/contracts";

export interface MemberTaskFormFieldErrors {
  title?: string;
  category?: string;
  priority?: string;
  dueTime?: string;
}

export interface MemberTaskFormErrorState {
  fieldErrors: MemberTaskFormFieldErrors;
  formError: string | null;
  isNotFound: boolean;
}

export interface MemberActionErrorState {
  message: string;
  isForbidden: boolean;
  isConflict: boolean;
  isNotFound: boolean;
}

export interface ChecklistStats {
  total: number;
  completed: number;
  remaining: number;
}

/** Computes task completion totals shown in the Member checklist header. */
export function computeChecklistStats(tasks: ReadonlyArray<MemberTaskDto>): ChecklistStats {
  const total = tasks.length;
  const completed = tasks.filter((task) => task.status === "Completed").length;
  return {
    total,
    completed,
    remaining: Math.max(0, total - completed),
  };
}

/** Resolves the next valid status transition when toggling a duty row. */
export function getNextTaskStatus(currentStatus: MemberTaskStatus): "Completed" | "In Progress" {
  return currentStatus === "Completed" ? "In Progress" : "Completed";
}

/** Maps a duty priority level to its semantic UI Badge variant. */
export function getPriorityBadgeVariant(priority: MemberTaskPriority): BadgeVariant {
  if (priority === "High") return "accent";
  if (priority === "Low") return "neutral";
  return "info";
}

/** Formats the avatar fallback initial safely for long, empty, or Unicode names. */
export function getInitialLetter(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "?";
  const [firstChar] = Array.from(trimmed);
  return (firstChar || "?").toLocaleUpperCase();
}

/** Maps API mutation errors from `POST /members/{userId}/tasks` into inline field or form messages. */
export function extractMemberTaskFormErrors(err: unknown): MemberTaskFormErrorState {
  if (!err) {
    return { fieldErrors: {}, formError: null, isNotFound: false };
  }

  if (!isApiError(err)) {
    return {
      fieldErrors: {},
      formError: err instanceof Error ? err.message : "Could not save duty.",
      isNotFound: false,
    };
  }

  if (err.isNotFound) {
    return { fieldErrors: {}, formError: err.message, isNotFound: true };
  }

  const fieldErrors: MemberTaskFormFieldErrors = {};
  for (const detail of err.details) {
    if (detail.field === "title" && !fieldErrors.title) fieldErrors.title = detail.message;
    if (detail.field === "category" && !fieldErrors.category) fieldErrors.category = detail.message;
    if (detail.field === "priority" && !fieldErrors.priority) fieldErrors.priority = detail.message;
    if (detail.field === "dueTime" && !fieldErrors.dueTime) fieldErrors.dueTime = detail.message;
  }

  const hasFieldError = Object.values(fieldErrors).some(Boolean);
  const showFormAlert = err.status === 409 || err.status !== 422 || !hasFieldError;

  return {
    fieldErrors,
    formError: showFormAlert ? err.message : null,
    isNotFound: false,
  };
}

/** Extracts user-facing error state for Member queries and task toggle mutations. */
export function extractMemberActionError(err: unknown): MemberActionErrorState | null {
  if (!err) return null;
  if (!isApiError(err)) {
    return {
      message: err instanceof Error ? err.message : "Request failed.",
      isForbidden: false,
      isConflict: false,
      isNotFound: false,
    };
  }
  return {
    message: err.message,
    isForbidden: err.isForbidden,
    isConflict: err.status === 409,
    isNotFound: err.isNotFound,
  };
}
