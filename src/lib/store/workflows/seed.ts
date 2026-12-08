import type { WorkflowDetailRecord, WorkflowWorkspaceBucket } from "../../types";
import { uuidV7 } from "../../uuid-v7";

export function createWorkflowSeedBucket(officeId: string): WorkflowWorkspaceBucket {
  const now = new Date().toISOString();

  // Default published workflow required by Office Files (#58)
  const defaultFolderId = uuidV7();
  const defaultWorkflowId = uuidV7();
  const defaultVersionId = uuidV7();
  const createdStateId = uuidV7();
  const completedStateId = uuidV7();
  const completeTransitionId = uuidV7();

  const defaultStates: WorkflowDetailRecord["states"] = [
    {
      id: createdStateId,
      workflowId: defaultWorkflowId,
      key: "created",
      label: "Created",
      type: "initial",
      onEnterEvent: "",
      positionX: 220,
      positionY: 40,
    },
    {
      id: completedStateId,
      workflowId: defaultWorkflowId,
      key: "completed",
      label: "Completed",
      type: "final",
      onEnterEvent: "",
      positionX: 220,
      positionY: 200,
    },
  ];
  const defaultTransitions: WorkflowDetailRecord["transitions"] = [
    {
      id: completeTransitionId,
      workflowId: defaultWorkflowId,
      sourceStateId: createdStateId,
      targetStateId: completedStateId,
      label: "Complete",
      triggerType: "manual",
      allowedRoles: ["tenant_owner", "office_manager", "staff"],
      event: "",
    },
  ];

  // Sample multi-step e-commerce workflow
  const ecomFolderId = uuidV7();
  const ecomWorkflowId = uuidV7();
  const cartId = uuidV7();
  const checkoutId = uuidV7();
  const paidId = uuidV7();
  const cancelledId = uuidV7();

  return {
    folders: [
      {
        id: defaultFolderId,
        officeId,
        name: "Default",
        parentId: null,
      },
      {
        id: ecomFolderId,
        officeId,
        name: "E-Commerce",
        parentId: null,
      },
    ],
    workflows: [
      {
        id: defaultWorkflowId,
        officeId,
        folderId: defaultFolderId,
        name: "Default File Lifecycle",
        version: "1.0",
        published: true,
        publishedVersionId: defaultVersionId,
        updatedAt: now,
        stateCount: defaultStates.length,
        states: defaultStates.map((s) => ({ ...s })),
        transitions: defaultTransitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
        versions: [
          {
            id: defaultVersionId,
            workflowId: defaultWorkflowId,
            version: "1.0",
            publishedAt: now,
            states: defaultStates.map((s) => ({ ...s })),
            transitions: defaultTransitions.map((t) => ({ ...t, allowedRoles: [...t.allowedRoles] })),
          },
        ],
      },
      {
        id: ecomWorkflowId,
        officeId,
        folderId: ecomFolderId,
        name: "Purchase Lifecycle",
        version: "1.0",
        published: false,
        publishedVersionId: null,
        updatedAt: now,
        stateCount: 4,
        states: [
          {
            id: cartId,
            workflowId: ecomWorkflowId,
            key: "cart",
            label: "Cart",
            type: "initial",
            onEnterEvent: "",
            positionX: 220,
            positionY: 40,
          },
          {
            id: checkoutId,
            workflowId: ecomWorkflowId,
            key: "checkout",
            label: "Checkout",
            type: "intermediate",
            onEnterEvent: "order.checkout_started",
            positionX: 220,
            positionY: 180,
          },
          {
            id: paidId,
            workflowId: ecomWorkflowId,
            key: "paid",
            label: "Paid",
            type: "final",
            onEnterEvent: "order.paid",
            positionX: 80,
            positionY: 320,
          },
          {
            id: cancelledId,
            workflowId: ecomWorkflowId,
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
            workflowId: ecomWorkflowId,
            sourceStateId: cartId,
            targetStateId: checkoutId,
            label: "Proceed to checkout",
            triggerType: "manual",
            allowedRoles: ["tenant_owner", "office_manager", "staff"],
            event: "",
          },
          {
            id: uuidV7(),
            workflowId: ecomWorkflowId,
            sourceStateId: checkoutId,
            targetStateId: paidId,
            label: "Confirm payment",
            triggerType: "webhook",
            allowedRoles: ["system"],
            event: "payment.succeeded",
          },
          {
            id: uuidV7(),
            workflowId: ecomWorkflowId,
            sourceStateId: checkoutId,
            targetStateId: cancelledId,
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
