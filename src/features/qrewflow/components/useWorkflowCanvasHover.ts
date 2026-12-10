"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TransitionFlowEdge } from "@/features/qrewflow/types/workflow";

export function useWorkflowCanvasHover() {
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const clearHoveredEdgeTimer = useRef<number | null>(null);

  const cancelHoveredEdgeClear = useCallback(() => {
    if (clearHoveredEdgeTimer.current !== null) {
      window.clearTimeout(clearHoveredEdgeTimer.current);
      clearHoveredEdgeTimer.current = null;
    }
  }, []);

  const onEdgeMouseEnter = useCallback(
    (_: React.MouseEvent, edge: TransitionFlowEdge) => {
      cancelHoveredEdgeClear();
      setHoveredEdgeId(edge.id);
    },
    [cancelHoveredEdgeClear],
  );

  const onEdgeMouseLeave = useCallback(() => {
    cancelHoveredEdgeClear();
    clearHoveredEdgeTimer.current = window.setTimeout(() => setHoveredEdgeId(null), 180);
  }, [cancelHoveredEdgeClear]);

  const onEdgeActionsMouseEnter = useCallback(
    (edgeId: string) => {
      cancelHoveredEdgeClear();
      setHoveredEdgeId(edgeId);
    },
    [cancelHoveredEdgeClear],
  );

  const onEdgeActionsMouseLeave = useCallback(() => {
    cancelHoveredEdgeClear();
    clearHoveredEdgeTimer.current = window.setTimeout(() => setHoveredEdgeId(null), 120);
  }, [cancelHoveredEdgeClear]);

  useEffect(() => () => cancelHoveredEdgeClear(), [cancelHoveredEdgeClear]);

  return {
    hoveredEdgeId,
    setHoveredEdgeId,
    onEdgeMouseEnter,
    onEdgeMouseLeave,
    onEdgeActionsMouseEnter,
    onEdgeActionsMouseLeave,
  };
}
