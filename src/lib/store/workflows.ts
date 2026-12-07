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

interface OfficeWorkflowBucket {
  folders: WorkflowFolderDto[];
  workflows: WorkflowDetailDto[];
}

function nextDraftVersion(version: string, wasPublished: boolean): string {
  if (!wasPublished) return version;
  const parts = version.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length >= 2 && parts.every((n) => Number.isFinite(n))) {
    return `${parts[0]}.${parts[1] + 1}`;
  }
  return `${version}-draft`;
}

function createSeedBucket(officeId: string): OfficeWorkflowBucket {
  const folderId = `wf_folder_${officeId}_ecommerce`;
  const workflowId = `wf_${officeId}_purchase`;
  const now = new Date().toISOString();

  return {
    folders: [
      {
        id: folderId,
        officeId,
        name: "E-Commerce",
        parentId: null,
      },
    ],
    workflows: [
      {
        id: workflowId,
        officeId,
        folderId,
        name: "Purchase Lifecycle",
        version: "1.0",
        published: false,
        updatedAt: now,
        stateCount: 4,
        states: [
          {
            id: `${workflowId}_s1`,
            workflowId,
            key: "cart",
            label: "Cart",
            type: "initial",
            onEnterEvent: "",
            positionX: 220,
            positionY: 40,
          },
          {
            id: `${workflowId}_s2`,
            workflowId,
            key: "checkout",
            label: "Checkout",
            type: "intermediate",
            onEnterEvent: "order.checkout_started",
            positionX: 220,
            positionY: 180,
          },
          {
            id: `${workflowId}_s3`,
            workflowId,
            key: "paid",
            label: "Paid",
            type: "final",
            onEnterEvent: "order.paid",
            positionX: 80,
            positionY: 320,
          },
          {
            id: `${workflowId}_s4`,
            workflowId,
            key: "cancelled",
            label: "Cancelled",
            type: "final",
            onEnterEvent: "order.cancelled",
            positionX: 360,
            positionY: 320,
          },
        ],
        transitions: [
          {
            id: `${workflowId}_t1`,
            workflowId,
            sourceStateId: `${workflowId}_s1`,
            targetStateId: `${workflowId}_s2`,
            label: "Proceed to checkout",
            triggerType: "manual",
            allowedRoles: ["tenant_owner", "office_manager", "staff"],
            event: "",
          },
          {
            id: `${workflowId}_t2`,
            workflowId,
            sourceStateId: `${workflowId}_s2`,
            targetStateId: `${workflowId}_s3`,
            label: "Confirm payment",
            triggerType: "webhook",
            allowedRoles: ["system"],
            event: "payment.succeeded",
          },
          {
            id: `${workflowId}_t3`,
            workflowId,
            sourceStateId: `${workflowId}_s2`,
            targetStateId: `${workflowId}_s4`,
            label: "Cancel order",
            triggerType: "manual",
            allowedRoles: ["tenant_owner", "office_manager"],
            event: "",
          },
        ],
      },
    ],
  };
}

export class WorkflowsStore {
  private readonly buckets = new Map<string, OfficeWorkflowBucket>();

  private ensureBucket(officeId: string): OfficeWorkflowBucket {
    const existing = this.buckets.get(officeId);
    if (existing) return existing;
    const seeded = createSeedBucket(officeId);
    this.buckets.set(officeId, seeded);
    return seeded;
  }

  getWorkspace(officeId: string): WorkflowWorkspaceResponse {
    const bucket = this.ensureBucket(officeId);
    return {
      folders: bucket.folders.map((f) => ({ ...f })),
      workflows: bucket.workflows.map((w) => ({
        ...w,
        states: w.states.map((s) => ({ ...s })),
        transitions: w.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
      })),
    };
  }

  listFolders(officeId: string): WorkflowFolderDto[] {
    return this.ensureBucket(officeId).folders.map((f) => ({ ...f }));
  }

  createFolder(officeId: string, input: CreateWorkflowFolderRequest): WorkflowFolderDto {
    const bucket = this.ensureBucket(officeId);
    const folder: WorkflowFolderDto = {
      id: `wf_folder_${crypto.randomUUID()}`,
      officeId,
      name: input.name.trim(),
      parentId: input.parentId ?? null,
    };
    bucket.folders.push(folder);
    return { ...folder };
  }

  renameFolder(officeId: string, folderId: string, name: string): WorkflowFolderDto | null {
    const bucket = this.ensureBucket(officeId);
    const folder = bucket.folders.find((f) => f.id === folderId);
    if (!folder) return null;
    folder.name = name.trim();
    return { ...folder };
  }

  deleteFolder(officeId: string, folderId: string): boolean {
    const bucket = this.ensureBucket(officeId);
    const index = bucket.folders.findIndex((f) => f.id === folderId);
    if (index === -1) return false;
    bucket.folders.splice(index, 1);
    bucket.workflows = bucket.workflows.filter((w) => w.folderId !== folderId);
    return true;
  }

  listWorkflows(officeId: string): WorkflowDetailDto[] {
    return this.getWorkspace(officeId).workflows;
  }

  getWorkflow(officeId: string, workflowId: string): WorkflowDetailDto | null {
    const bucket = this.ensureBucket(officeId);
    const wf = bucket.workflows.find((w) => w.id === workflowId);
    if (!wf) return null;
    return {
      ...wf,
      states: wf.states.map((s) => ({ ...s })),
      transitions: wf.transitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
    };
  }

  createWorkflow(officeId: string, input: CreateWorkflowRequest): WorkflowDetailDto {
    const bucket = this.ensureBucket(officeId);
    const workflowId = `wf_${crypto.randomUUID()}`;
    const states = (input.states ?? []).map((s) => ({ ...s, workflowId }));
    const transitions = (input.transitions ?? []).map((t) => ({
      ...t,
      workflowId,
      allowedRoles: [...t.allowedRoles],
    }));

    const wf: WorkflowDetailDto = {
      id: workflowId,
      officeId,
      folderId: input.folderId,
      name: input.name.trim(),
      version: input.version ?? "1.0",
      published: false,
      updatedAt: new Date().toISOString(),
      stateCount: states.length,
      states,
      transitions,
    };
    bucket.workflows.unshift(wf);
    return this.getWorkflow(officeId, workflowId)!;
  }

  updateWorkflow(
    officeId: string,
    workflowId: string,
    input: UpdateWorkflowRequest,
  ): WorkflowDetailDto | null {
    const bucket = this.ensureBucket(officeId);
    const wf = bucket.workflows.find((w) => w.id === workflowId);
    if (!wf) return null;

    if (input.name !== undefined) wf.name = input.name.trim();
    if (input.folderId !== undefined) wf.folderId = input.folderId;
    wf.version = nextDraftVersion(wf.version, wf.published);
    wf.published = false;
    wf.updatedAt = new Date().toISOString();
    return this.getWorkflow(officeId, workflowId);
  }

  deleteWorkflow(officeId: string, workflowId: string): boolean {
    const bucket = this.ensureBucket(officeId);
    const index = bucket.workflows.findIndex((w) => w.id === workflowId);
    if (index === -1) return false;
    bucket.workflows.splice(index, 1);
    return true;
  }

  saveWorkflowGraph(
    officeId: string,
    workflowId: string,
    input: SaveWorkflowGraphRequest,
  ): WorkflowDetailDto | null {
    const bucket = this.ensureBucket(officeId);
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
    return this.getWorkflow(officeId, workflowId);
  }

  publishWorkflow(
    officeId: string,
    workflowId: string,
  ):
    | { ok: true; workflow: WorkflowDetailDto }
    | { ok: false; notFound: true }
    | { ok: false; notFound: false; details: WorkflowGraphValidationDetail[] } {
    const bucket = this.ensureBucket(officeId);
    const wf = bucket.workflows.find((w) => w.id === workflowId);
    if (!wf) return { ok: false, notFound: true };

    const details = validateWorkflowGraphRules(wf.states, wf.transitions);
    if (details.length > 0) {
      return { ok: false, notFound: false, details };
    }

    wf.published = true;
    wf.updatedAt = new Date().toISOString();
    return { ok: true, workflow: this.getWorkflow(officeId, workflowId)! };
  }
}

export const workflowsStore = new WorkflowsStore();
