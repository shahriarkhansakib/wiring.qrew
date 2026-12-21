import { isApiError } from "@/api";
import type { FileStageDto, FileStageTransitionDto } from "@/contracts";

export function slugifyFileStageKey(name: string): string {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replace(/[_-]+$/, "");
  return normalized.slice(0, 64);
}

export function reorderStageIdsByOffset(
  stages: readonly FileStageDto[],
  stageId: string,
  offset: -1 | 1
): string[] | null {
  const sorted = stages
    .filter((s) => s.retiredAt === null)
    .slice()
    .sort((a, b) => a.position - b.position);
  const idx = sorted.findIndex((s) => s.id === stageId);
  if (idx === -1) return null;
  const targetIdx = idx + offset;
  if (targetIdx < 0 || targetIdx >= sorted.length) return null;
  const ids = sorted.map((s) => s.id);
  const [moved] = ids.splice(idx, 1);
  ids.splice(targetIdx, 0, moved!);
  return ids;
}

export function transitionPairKey(fromStageId: string, toStageId: string): string {
  return `${fromStageId}:${toStageId}`;
}

export function buildTransitionSet(
  transitions: readonly Pick<FileStageTransitionDto, "fromStageId" | "toStageId">[]
): Set<string> {
  return new Set(transitions.map((t) => transitionPairKey(t.fromStageId, t.toStageId)));
}

export function toggleTransitionPair(
  current: ReadonlySet<string>,
  fromStageId: string,
  toStageId: string
): Set<string> {
  const next = new Set(current);
  if (fromStageId === toStageId) return next;
  const key = transitionPairKey(fromStageId, toStageId);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}

export function toggleFieldKey(current: readonly string[], fieldKey: string): string[] {
  if (current.includes(fieldKey)) {
    return current.filter((k) => k !== fieldKey);
  }
  return [...current, fieldKey];
}

export function mapWorkflowConfigApiError(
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
    }
  }
  if (err.status === 409 && err.code === "DUPLICATE_STAGE_KEY" && !fieldErrors.key) {
    fieldErrors.key = err.message;
  }

  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return {
    formError: hasFieldErrors ? null : err.message || fallback,
    fieldErrors,
  };
}
