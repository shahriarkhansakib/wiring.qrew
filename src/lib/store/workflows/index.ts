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
import type { DataStore } from "../../data-store";
import type {
  WorkflowDetailRecord,
  WorkflowFolderRecord,
  WorkflowVersionRecord,
  WorkflowWorkspaceBucket,
} from "../../types";
import { uuidV7 } from "../../uuid-v7";
import { createWorkflowSeedBucket } from "./seed";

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
  if (!db.data.workflowWorkspaces) {
    db.data.workflowWorkspaces = {};
  }
  const existing = db.data.workflowWorkspaces[officeId];
  if (existing) return existing;

  const seeded = createWorkflowSeedBucket(officeId);
  db.data.workflowWorkspaces[officeId] = seeded;
  db.save();
  return seeded;
}

function findFolder(bucket: WorkflowWorkspaceBucket, folderId: string): WorkflowFolderRecord | undefined {
  const id = folderId.toLowerCase();
  return bucket.folders.find((f) => f.id.toLowerCase() === id);
}

function findWorkflow(bucket: WorkflowWorkspaceBucket, workflowId: string): WorkflowDetailRecord | undefined {
  const id = workflowId.toLowerCase();
  return bucket.workflows.find((w) => w.id.toLowerCase() === id);
}

export function getWorkflowWorkspace(db: DataStore, officeId: string): WorkflowWorkspaceResponse {
  const bucket = ensureBucket(db, officeId);
  return {
    folders: bucket.folders.map((f) => ({ ...f })),
    workflows: bucket.workflows.map(cloneWorkflow),
  };
}

export function getDefaultPublishedWorkflowVersion(
  db: DataStore,
  officeId: string,
): { workflow: WorkflowDetailDto; version: WorkflowVersionRecord } {
  const bucket = ensureBucket(db, officeId);
  const published =
    bucket.workflows.find((w) => w.published && w.publishedVersionId) ?? bucket.workflows[0];
  const version =
    published.versions.find((v) => v.id === published.publishedVersionId) ?? published.versions[0];
  return {
    workflow: cloneWorkflow(published),
    version: {
      ...version,
      states: version.states.map((s) => ({ ...s })),
      transitions: version.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
    },
  };
}

export function createWorkflowFolder(
  db: DataStore,
  officeId: string,
  input: CreateWorkflowFolderRequest,
): { ok: true; folder: WorkflowFolderDto } | { ok: false; code: "FOLDER_NOT_FOUND" } {
  const bucket = ensureBucket(db, officeId);
  let parentId: string | null = null;
  if (input.parentId) {
    const parent = findFolder(bucket, input.parentId);
    if (!parent) return { ok: false, code: "FOLDER_NOT_FOUND" };
    parentId = parent.id;
  }

  const folder: WorkflowFolderRecord = {
    id: uuidV7(),
    officeId,
    name: input.name.trim(),
    parentId,
  };
  bucket.folders.push(folder);
  db.save();
  return { ok: true, folder: { ...folder } };
}

export function renameWorkflowFolder(
  db: DataStore,
  officeId: string,
  folderId: string,
  name: string,
): WorkflowFolderDto | null {
  const bucket = ensureBucket(db, officeId);
  const folder = findFolder(bucket, folderId);
  if (!folder) return null;
  folder.name = name.trim();
  db.save();
  return { ...folder };
}

export function deleteWorkflowFolder(
  db: DataStore,
  officeId: string,
  folderId: string,
): { ok: true } | { ok: false; code: "FOLDER_NOT_FOUND" | "FOLDER_NOT_EMPTY" } {
  const bucket = ensureBucket(db, officeId);
  const target = folderId.toLowerCase();
  const index = bucket.folders.findIndex((f) => f.id.toLowerCase() === target);
  if (index === -1) return { ok: false, code: "FOLDER_NOT_FOUND" };

  const canonicalId = bucket.folders[index].id.toLowerCase();
  const hasWorkflows = bucket.workflows.some((w) => w.folderId.toLowerCase() === canonicalId);
  const hasChildren = bucket.folders.some((f) => f.parentId?.toLowerCase() === canonicalId);
  if (hasWorkflows || hasChildren) {
    return { ok: false, code: "FOLDER_NOT_EMPTY" };
  }

  bucket.folders.splice(index, 1);
  db.save();
  return { ok: true };
}

export function getWorkflow(db: DataStore, officeId: string, workflowId: string): WorkflowDetailDto | null {
  const bucket = ensureBucket(db, officeId);
  const wf = findWorkflow(bucket, workflowId);
  return wf ? cloneWorkflow(wf) : null;
}

export function createWorkflow(
  db: DataStore,
  officeId: string,
  input: CreateWorkflowRequest,
): { ok: true; workflow: WorkflowDetailDto } | { ok: false; code: "FOLDER_NOT_FOUND" } {
  const bucket = ensureBucket(db, officeId);
  const folder = findFolder(bucket, input.folderId);
  if (!folder) return { ok: false, code: "FOLDER_NOT_FOUND" };

  const workflowId = uuidV7();
  const states = (input.states ?? []).map((s) => ({ ...s, workflowId }));
  const transitions = (input.transitions ?? []).map((t) => ({
    ...t,
    workflowId,
    allowedRoles: [...t.allowedRoles],
  }));

  const wf: WorkflowDetailRecord = {
    id: workflowId,
    officeId,
    folderId: folder.id,
    name: input.name.trim(),
    version: input.version?.trim() || "1.0",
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
  return { ok: true, workflow: cloneWorkflow(wf) };
}

export function updateWorkflow(
  db: DataStore,
  officeId: string,
  workflowId: string,
  input: UpdateWorkflowRequest,
):
  | { ok: true; workflow: WorkflowDetailDto }
  | { ok: false; code: "WORKFLOW_NOT_FOUND" | "FOLDER_NOT_FOUND" } {
  const bucket = ensureBucket(db, officeId);
  const wf = findWorkflow(bucket, workflowId);
  if (!wf) return { ok: false, code: "WORKFLOW_NOT_FOUND" };

  if (input.folderId !== undefined) {
    const folder = findFolder(bucket, input.folderId);
    if (!folder) return { ok: false, code: "FOLDER_NOT_FOUND" };
    wf.folderId = folder.id;
  }

  if (input.name !== undefined) {
    wf.name = input.name.trim();
  }

  // Renaming or moving a workflow never unpublishes it or bumps its version.
  wf.updatedAt = new Date().toISOString();
  db.save();
  return { ok: true, workflow: cloneWorkflow(wf) };
}

export function deleteWorkflow(db: DataStore, officeId: string, workflowId: string): boolean {
  const bucket = ensureBucket(db, officeId);
  const target = workflowId.toLowerCase();
  const index = bucket.workflows.findIndex((w) => w.id.toLowerCase() === target);
  if (index === -1) return false;
  bucket.workflows.splice(index, 1);
  db.save();
  return true;
}

export function saveWorkflowGraph(
  db: DataStore,
  officeId: string,
  workflowId: string,
  input: SaveWorkflowGraphRequest,
): WorkflowDetailDto | null {
  const bucket = ensureBucket(db, officeId);
  const wf = findWorkflow(bucket, workflowId);
  if (!wf) return null;

  wf.states = input.states.map((s) => ({ ...s, workflowId: wf.id }));
  wf.transitions = input.transitions.map((t) => ({
    ...t,
    workflowId: wf.id,
    allowedRoles: [...t.allowedRoles],
  }));
  wf.stateCount = wf.states.length;

  // Editing a published workflow leaves frozen published versions intact and moves the draft forward.
  if (wf.published) {
    wf.version = nextDraftVersion(wf.version, true);
    wf.published = false;
  }

  wf.updatedAt = new Date().toISOString();
  db.save();
  return cloneWorkflow(wf);
}

export function publishWorkflow(
  db: DataStore,
  officeId: string,
  workflowId: string,
):
  | { ok: true; workflow: WorkflowDetailDto; publishedVersion: WorkflowVersionRecord }
  | { ok: false; notFound: true }
  | { ok: false; notFound: false; details: WorkflowGraphValidationDetail[] } {
  const bucket = ensureBucket(db, officeId);
  const wf = findWorkflow(bucket, workflowId);
  if (!wf) return { ok: false, notFound: true };

  const details = validateWorkflowGraphRules(wf.states, wf.transitions);
  if (details.length > 0) {
    return { ok: false, notFound: false, details };
  }

  if (wf.published && wf.publishedVersionId) {
    const existing = wf.versions.find((v) => v.id === wf.publishedVersionId);
    if (existing) {
      return {
        ok: true,
        workflow: cloneWorkflow(wf),
        publishedVersion: {
          ...existing,
          states: existing.states.map((s) => ({ ...s })),
          transitions: existing.transitions.map((t) => ({
            ...t,
            allowedRoles: [...t.allowedRoles],
          })),
        },
      };
    }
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
  wf.publishedVersionId = versionRecord.id;
  wf.published = true;
  wf.updatedAt = now;
  db.save();

  return {
    ok: true,
    workflow: cloneWorkflow(wf),
    publishedVersion: {
      ...versionRecord,
      states: versionRecord.states.map((s) => ({ ...s })),
      transitions: versionRecord.transitions.map((t) => ({
        ...t,
        allowedRoles: [...t.allowedRoles],
      })),
    },
  };
}
