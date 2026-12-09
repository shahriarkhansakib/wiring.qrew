"use client";

import { createContext, useContext } from "react";

export interface PendingConnectionSource {
  nodeId: string;
  handleId: string;
}

interface CanvasInteractionContextValue {
  pendingSource: PendingConnectionSource | null;
  selectedNodeId: string | null;
  hoveredEdgeId: string | null;
  onHandleClick: (nodeId: string, type: "source" | "target", handleId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
  onInsertNodeOnEdge: (edgeId: string) => void;
  onEdgeActionsMouseEnter: (edgeId: string) => void;
  onEdgeActionsMouseLeave: () => void;
  onEdgeContextMenu: (event: React.MouseEvent, edgeId: string) => void;
}

export const CanvasInteractionContext = createContext<CanvasInteractionContextValue | null>(null);

export function useCanvasInteraction() {
  const context = useContext(CanvasInteractionContext);
  if (!context) throw new Error("Canvas interactions must be used inside the workflow canvas.");
  return context;
}
