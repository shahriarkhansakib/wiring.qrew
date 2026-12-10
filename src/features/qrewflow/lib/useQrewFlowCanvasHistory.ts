"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  snapshotCanvas,
  type CanvasDragSnapshot,
  type CanvasHistory,
  type CanvasSnapshot,
} from "@/features/qrewflow/lib/qrewflow-workspace-helpers";
import type { StateFlowNode, TransitionFlowEdge, WorkflowFile } from "@/features/qrewflow/types/workflow";

interface UseQrewFlowCanvasHistoryOptions {
  activeWorkflowId: string;
  nodes: StateFlowNode[];
  edges: TransitionFlowEdge[];
  updateActiveWorkflow: (updater: (workflow: WorkflowFile) => WorkflowFile, markUpdated?: boolean) => void;
  clearSelection: () => void;
}

export function useQrewFlowCanvasHistory({
  activeWorkflowId,
  nodes,
  edges,
  updateActiveWorkflow,
  clearSelection,
}: UseQrewFlowCanvasHistoryOptions) {
  const [historyRevision, setHistoryRevision] = useState(0);
  const [historyAvailability, setHistoryAvailability] = useState({ canUndo: false, canRedo: false });
  const historyRef = useRef(new Map<string, CanvasHistory>());
  const dragSnapshotRef = useRef<CanvasDragSnapshot | null>(null);

  useEffect(() => {
    const history = historyRef.current.get(activeWorkflowId);
    setHistoryAvailability({
      canUndo: Boolean(history?.past.length),
      canRedo: Boolean(history?.future.length),
    });
  }, [activeWorkflowId, historyRevision]);

  const recordCanvasHistory = useCallback((workflowId: string, snapshot: CanvasSnapshot) => {
    let history = historyRef.current.get(workflowId);
    if (!history) {
      history = { past: [], future: [] };
      historyRef.current.set(workflowId, history);
    }
    let changed = false;
    if (JSON.stringify(history.past.at(-1)) !== JSON.stringify(snapshot)) {
      history.past.push(snapshot);
      if (history.past.length > 100) history.past.shift();
      changed = true;
    }
    if (history.future.length) {
      history.future = [];
      changed = true;
    }
    if (changed) setHistoryRevision((revision) => revision + 1);
  }, []);

  const pushCanvasHistory = useCallback(() => {
    if (!activeWorkflowId) return;
    recordCanvasHistory(activeWorkflowId, snapshotCanvas(nodes, edges));
  }, [activeWorkflowId, edges, nodes, recordCanvasHistory]);

  const beginCanvasDrag = useCallback(() => {
    if (!activeWorkflowId) return;
    dragSnapshotRef.current = {
      workflowId: activeWorkflowId,
      snapshot: snapshotCanvas(nodes, edges),
    };
  }, [activeWorkflowId, edges, nodes]);

  const finishCanvasDrag = useCallback(() => {
    const drag = dragSnapshotRef.current;
    dragSnapshotRef.current = null;
    if (!drag || drag.workflowId !== activeWorkflowId) return;
    if (JSON.stringify(drag.snapshot) !== JSON.stringify(snapshotCanvas(nodes, edges))) {
      recordCanvasHistory(drag.workflowId, drag.snapshot);
    }
  }, [activeWorkflowId, edges, nodes, recordCanvasHistory]);

  const restoreCanvasHistory = useCallback((direction: "undo" | "redo") => {
    if (!activeWorkflowId) return;
    const history = historyRef.current.get(activeWorkflowId);
    const source = direction === "undo" ? history?.past : history?.future;
    if (!history || !source?.length) return;

    const current = snapshotCanvas(nodes, edges);
    const previous = source.pop()!;
    (direction === "undo" ? history.future : history.past).push(current);
    setHistoryRevision((revision) => revision + 1);
    updateActiveWorkflow((workflow) => ({ ...workflow, ...previous, published: false }));
    clearSelection();
  }, [activeWorkflowId, clearSelection, edges, nodes, updateActiveWorkflow]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select, [role='textbox']"))
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key !== "z") return;
      event.preventDefault();
      restoreCanvasHistory(event.shiftKey ? "redo" : "undo");
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [restoreCanvasHistory]);

  return {
    canUndo: historyAvailability.canUndo,
    canRedo: historyAvailability.canRedo,
    historyRef,
    pushCanvasHistory,
    beginCanvasDrag,
    finishCanvasDrag,
    restoreCanvasHistory,
  };
}
