import {
  validateWorkflowGraphRules,
  type CreateWorkflowFolderRequest,
  type CreateWorkflowRequest,
  type SaveWorkflowGraphRequest,
  type UpdateWorkflowRequest,
  type WorkflowDetailDto,
  type WorkflowFolderDto,
  type WorkflowGraphValidationDetail,
  type WorkflowWorkspaceResponse,
} from "@/contracts";
import type { DataStore } from "@/lib/data-store";
import type {
  WorkflowDetailRecord,
  WorkflowVersionRecord,
  WorkflowWorkspaceBucket,
} from "@/lib/types";
import { uuidV7 } from "@/lib/uuid-v7";
import { createWorkflowSeedBucket } from "@/lib/seed/workflows";

function nextDraftVersion(version: string, wasPublished: boolean): string {
  if (!wasPublished) return version;
  const parts = version.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length >= 2 && parts.every((n) => Number.isFinite(n))) {
    return `${parts[0]}.${parts[1] + 1}`;
  }
  return `${version}-draft`;
}

function cloneWorkflow(wf: WorkflowDetailRecord): WorkflowDetailDto {
  return {
    ...wf,
    states: wf.states.map((s) => ({ ...s })),
    transitions: wf.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
    versions: wf.versions.map((v) => ({
      ...v,
      states: v.states.map((s) => ({ ...s })),
      transitions: v.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
    })),
  };
}

function ensureBucket(db: DataStore, officeId: string): WorkflowWorkspaceBucket {
  const key = officeId.toLowerCase();
  const state = (db as unknown as { data: { workflowWorkspaces?: Record<string, WorkflowWorkspaceBucket> } }).data;
  if (!state.workflowWorkspaces) {
    state.workflowWorkspaces = {};
  }
  const existing = state.workflowWorkspaces[key];
  if (existing) return existing;
  const seeded = createWorkflowSeedBucket(key);
  state.workflowWorkspaces[key] = seeded;
  db.save();
  return seeded;
}

export function getWorkflowWorkspace(db: DataStore, officeId: string): WorkflowWorkspaceResponse {
  const bucket = ensureBucket(db, officeId);
  return {
    folders: bucket.folders.map((f) => ({ ...f })),
    workflows: bucket.workflows.map(cloneWorkflow),
  };
}

export function createWorkflowFolder(
  db: DataStore,
  officeId: string,
  input: CreateWorkflowFolderRequest,
): WorkflowFolderDto | null {
  const bucket = ensureBucket(db, officeId);
  if (input.parentId && !bucket.folders.some((f) => f.id === input.parentId)) {
    return null;
  }
  const folder: WorkflowFolderDto = {
    id: uuidV7(),
    officeId: officeId.toLowerCase(),
    name: input.name.trim(),
    parentId: input.parentId ?? null,
  };
  bucket.folders.push(folder);
  db.save();
  return { ...folder };
}

export function renameWorkflowFolder(
  db: DataStore,
  officeId: string,
  folderId: string,
  name: string,
): WorkflowFolderDto | null {
  const bucket = ensureBucket(db, officeId);
  const folder = bucket.folders.find((f) => f.id === folderId);
  if (!folder) return null;
  folder.name = name.trim();
  db.save();
  return { ...folder };
}

export function deleteWorkflowFolder(
  db: DataStore,
  officeId: string,
  folderId: string,
): { ok: true } | { ok: false; notEmpty: boolean } {
  const bucket = ensureBucket(db, officeId);
  const index = bucket.folders.findIndex((f) => f.id === folderId);
  if (index === -1) return { ok: false, notEmpty: false };

  const hasChildren = bucket.folders.some((f) => f.parentId === folderId);
  const hasWorkflows = bucket.workflows.some((w) => w.folderId === folderId);
  if (hasChildren || hasWorkflows) {
    return { ok: false, notEmpty: true };
  }

  bucket.folders.splice(index, 1);
  db.save();
  return { ok: true };
}

export function getWorkflowDetail(
  db: DataStore,
  officeId: string,
  workflowId: string,
): WorkflowDetailDto | null {
  const bucket = ensureBucket(db, officeId);
  const wf = bucket.workflows.find((w) => w.id === workflowId);
  return wf ? cloneWorkflow(wf) : null;
}

export function createWorkflowRecord(
  db: DataStore,
  officeId: string,
  input: CreateWorkflowRequest,
): WorkflowDetailDto | null {
  const bucket = ensureBucket(db, officeId);
  if (!bucket.folders.some((f) => f.id === input.folderId)) {
    return null;
  }

  const workflowId = uuidV7();
  const states = (input.states ?? []).map((s) => ({ ...s, workflowId }));
  const transitions = (input.transitions ?? []).map((t) => ({
    ...t,
    workflowId,
    allowedRoles: [...t.allowedRoles],
  }));

  const wf: WorkflowDetailRecord = {
    id: workflowId,
    officeId: officeId.toLowerCase(),
    folderId: input.folderId,
    name: input.name.trim(),
    version: input.version ?? "1.0",
    published: false,
    publishedVersionId: null,
    updatedAt: new Date().toISOString(),
    stateCount: states.length,
    states,
    transitions,
    versions: [],
  };
  bucket.workflows.unshift(wf);
  db.save();
  return cloneWorkflow(wf);
}

export function updateWorkflowRecord(
  db: DataStore,
  officeId: string,
  workflowId: string,
  input: UpdateWorkflowRequest,
):
  | { ok: true; workflow: WorkflowDetailDto }
  | { ok: false; reason: "WORKFLOW_NOT_FOUND" | "FOLDER_NOT_FOUND" } {
  const bucket = ensureBucket(db, officeId);
  const wf = bucket.workflows.find((w) => w.id === workflowId);
  if (!wf) return { ok: false, reason: "WORKFLOW_NOT_FOUND" };

  if (input.folderId !== undefined && !bucket.folders.some((f) => f.id === input.folderId)) {
    return { ok: false, reason: "FOLDER_NOT_FOUND" };
  }

  if (input.name !== undefined) wf.name = input.name.trim();
  if (input.folderId !== undefined) wf.folderId = input.folderId;
  wf.updatedAt = new Date().toISOString();
  db.save();
  return { ok: true, workflow: cloneWorkflow(wf) };
}

export function deleteWorkflowRecord(
  db: DataStore,
  officeId: string,
  workflowId: string,
): boolean {
  const bucket = ensureBucket(db, officeId);
  const index = bucket.workflows.findIndex((w) => w.id === workflowId);
  if (index === -1) return false;
  bucket.workflows.splice(index, 1);
  db.save();
  return true;
}

export function saveWorkflowGraphRecord(
  db: DataStore,
  officeId: string,
  workflowId: string,
  input: SaveWorkflowGraphRequest,
): WorkflowDetailDto | null {
  const bucket = ensureBucket(db, officeId);
  const wf = bucket.workflows.find((w) => w.id === workflowId);
  if (!wf) return null;

  wf.states = input.states.map((s) => ({ ...s, workflowId }));
  wf.transitions = input.transitions.map((t) => ({
    ...t,
    workflowId,
    allowedRoles: [...t.allowedRoles],
  }));
  wf.stateCount = wf.states.length;
  wf.version = nextDraftVersion(wf.version, wf.published);
  wf.published = false;
  wf.updatedAt = new Date().toISOString();
  db.save();
  return cloneWorkflow(wf);
}

export function publishWorkflowRecord(
  db: DataStore,
  officeId: string,
  workflowId: string,
):
  | { ok: true; workflow: WorkflowDetailDto; version: WorkflowVersionRecord }
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; details: WorkflowGraphValidationDetail[] } {
  const bucket = ensureBucket(db, officeId);
  const wf = bucket.workflows.find((w) => w.id === workflowId);
  if (!wf) return { ok: false, notFound: true };

  const details = validateWorkflowGraphRules(wf.states, wf.transitions);
  if (details.length > 0) {
    return { ok: false, notFound: false, details };
  }

  const now = new Date().toISOString();
  const versionRecord: WorkflowVersionRecord = {
    id: uuidV7(),
    workflowId: wf.id,
    version: wf.version,
    publishedAt: now,
    states: wf.states.map((s) => ({ ...s })),
    transitions: wf.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
  };
  wf.versions.push(versionRecord);
  wf.published = true;
  wf.publishedVersionId = versionRecord.id;
  wf.updatedAt = now;
  db.save();
  return { ok: true, workflow: cloneWorkflow(wf), version: versionRecord };
}

export function getDefaultPublishedWorkflowVersion(db: DataStore, officeId: string) {
  const bucket = ensureBucket(db, officeId);
  const defaultWf = bucket.workflows.find((w) => w.published) ?? bucket.workflows[0];
  const version =
    defaultWf.versions.find((v) => v.id === defaultWf.publishedVersionId) ??
    defaultWf.versions[defaultWf.versions.length - 1];
  return {
    workflow: defaultWf,
    version,
  };
}
