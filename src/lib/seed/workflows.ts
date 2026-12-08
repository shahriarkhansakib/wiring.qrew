import type { WorkflowWorkspaceBucket } from "@/lib/types";
import { uuidV7 } from "@/lib/uuid-v7";

export function createWorkflowSeedBucket(officeId: string): WorkflowWorkspaceBucket {
  const defaultFolderId = uuidV7();
  const defaultWfId = uuidV7();
  const defaultVersionId = uuidV7();
  const d1 = uuidV7();
  const d2 = uuidV7();
  const dt1 = uuidV7();

  const ecommerceFolderId = uuidV7();
  const purchaseWfId = uuidV7();
  const s1 = uuidV7();
  const s2 = uuidV7();
  const s3 = uuidV7();
  const s4 = uuidV7();
  const now = new Date().toISOString();

  const defaultStates = [
    {
      id: d1,
      workflowId: defaultWfId,
      key: "created",
      label: "Created",
      type: "initial" as const,
      onEnterEvent: "",
      positionX: 220,
      positionY: 60,
    },
    {
      id: d2,
      workflowId: defaultWfId,
      key: "completed",
      label: "Completed",
      type: "final" as const,
      onEnterEvent: "",
      positionX: 220,
      positionY: 220,
    },
  ];
  const defaultTransitions = [
    {
      id: dt1,
      workflowId: defaultWfId,
      sourceStateId: d1,
      targetStateId: d2,
      label: "Complete",
      triggerType: "manual" as const,
      allowedRoles: ["tenant_owner", "office_manager", "staff"],
      event: "",
    },
  ];

  return {
    folders: [
      {
        id: defaultFolderId,
        officeId,
        name: "Default",
        parentId: null,
      },
      {
        id: ecommerceFolderId,
        officeId,
        name: "E-Commerce",
        parentId: null,
      },
    ],
    workflows: [
      {
        id: defaultWfId,
        officeId,
        folderId: defaultFolderId,
        name: "Default Workflow",
        version: "1.0",
        published: true,
        publishedVersionId: defaultVersionId,
        updatedAt: now,
        stateCount: 2,
        states: defaultStates,
        transitions: defaultTransitions,
        versions: [
          {
            id: defaultVersionId,
            workflowId: defaultWfId,
            version: "1.0",
            publishedAt: now,
            states: defaultStates.map((s) => ({ ...s })),
            transitions: defaultTransitions.map((t) => ({
              ...t,
              allowedRoles: [...t.allowedRoles],
            })),
          },
        ],
      },
      {
        id: purchaseWfId,
        officeId,
        folderId: ecommerceFolderId,
        name: "Purchase Lifecycle",
        version: "1.0",
        published: false,
        publishedVersionId: null,
        updatedAt: now,
        stateCount: 4,
        states: [
          {
            id: s1,
            workflowId: purchaseWfId,
            key: "cart",
            label: "Cart",
            type: "initial",
            onEnterEvent: "",
            positionX: 220,
            positionY: 40,
          },
          {
            id: s2,
            workflowId: purchaseWfId,
            key: "checkout",
            label: "Checkout",
            type: "intermediate",
            onEnterEvent: "order.checkout_started",
            positionX: 220,
            positionY: 180,
          },
          {
            id: s3,
            workflowId: purchaseWfId,
            key: "paid",
            label: "Paid",
            type: "final",
            onEnterEvent: "order.paid",
            positionX: 80,
            positionY: 320,
          },
          {
            id: s4,
            workflowId: purchaseWfId,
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
            id: uuidV7(),
            workflowId: purchaseWfId,
            sourceStateId: s1,
            targetStateId: s2,
            label: "Proceed to checkout",
            triggerType: "manual",
            allowedRoles: ["tenant_owner", "office_manager", "staff"],
            event: "",
          },
          {
            id: uuidV7(),
            workflowId: purchaseWfId,
            sourceStateId: s2,
            targetStateId: s3,
            label: "Confirm payment",
            triggerType: "webhook",
            allowedRoles: ["system"],
            event: "payment.succeeded",
          },
          {
            id: uuidV7(),
            workflowId: purchaseWfId,
            sourceStateId: s2,
            targetStateId: s4,
            label: "Cancel order",
            triggerType: "manual",
            allowedRoles: ["tenant_owner", "office_manager"],
            event: "",
          },
        ],
        versions: [],
      },
    ],
  };
}
