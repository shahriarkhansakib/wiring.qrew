import { isApiError } from "@/api";
import type {
  FieldDefinitionDto,
  FileDto,
  FileStageDto,
  FileWorkflowDto,
} from "@/contracts";

export function getAllowedTargetStages(
  currentStageId: string,
  workflow: FileWorkflowDto | undefined
): FileStageDto[] {
  if (!workflow) return [];
  const allowedIds = new Set(
    workflow.transitions
      .filter((t) => t.fromStageId === currentStageId)
      .map((t) => t.toStageId)
  );
  return workflow.stages
    .filter((s) => s.retiredAt === null && allowedIds.has(s.id))
    .slice()
    .sort((a, b) => a.position - b.position);
}

export function getRequiredFieldKeysForStage(
  stageId: string,
  workflow: FileWorkflowDto | undefined
): string[] {
  if (!workflow) return [];
  return workflow.requiredFields
    .filter((rf) => rf.stageId === stageId)
    .map((rf) => rf.fieldKey);
}

export function getRequiredFieldDefinitionsForStage(
  stageId: string,
  workflow: FileWorkflowDto | undefined,
  definitions: readonly FieldDefinitionDto[]
): FieldDefinitionDto[] {
  const keys = new Set(getRequiredFieldKeysForStage(stageId, workflow));
  if (keys.size === 0) return [];
  return definitions
    .filter((d) => d.retiredAt === null && keys.has(d.key))
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((d) => ({ ...d, required: true }));
}

export function isOpsFieldFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  return true;
}

export function getFileLifecycleBadge(
  file: Pick<FileDto, "lifecycle" | "archivedAt">
): { label: string; variant: "info" | "success" | "danger" | "neutral" } {
  if (file.archivedAt !== null) {
    return { label: "Archived", variant: "neutral" };
  }
  switch (file.lifecycle) {
    case "open":
      return { label: "Open", variant: "info" };
    case "completed":
      return { label: "Completed", variant: "success" };
    case "cancelled":
      return { label: "Cancelled", variant: "danger" };
  }
}

export function mapOpsFileApiError(
  err: unknown,
  fallback: string
): { formError: string | null; fieldErrors: Record<string, string> } {
  if (!isApiError(err)) {
    return {
      formError: err instanceof Error ? err.message : fallback,
      fieldErrors: {},
    };
  }
  if (err.status === 401) {
    return { formError: null, fieldErrors: {} };
  }

  const fieldErrors: Record<string, string> = {};
  for (const detail of err.details) {
    if (detail.field) {
      fieldErrors[detail.field] = detail.message;
      if (!detail.field.startsWith("fields.")) {
        fieldErrors[`fields.${detail.field}`] = detail.message;
      }
    }
  }

  const hasDetails = err.details.length > 0;
  const formError =
    hasDetails && err.status === 422
      ? err.message || "Please check the highlighted fields."
      : err.message || fallback;

  return { formError, fieldErrors };
}

export function pickAllowedFieldValues(
  fields: Readonly<Record<string, unknown>>,
  allowedKeys: readonly string[]
): Record<string, unknown> {
  const allowed = new Set(allowedKeys);
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (allowed.has(key)) {
      next[key] = value;
    }
  }
  return next;
}

export function formatLinkedRecordCountNote(
  shown: number,
  total: number,
  noun: string
): string | null {
  if (total <= shown) return null;
  return `Showing ${shown} of ${total} linked ${noun}.`;
}
