"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  useEdges,
  useReactFlow,
  type EdgeProps,
} from "@xyflow/react";
import { LockKeyhole } from "lucide-react";
import { memo, useMemo } from "react";
import { useCanvasInteraction } from "@/features/qrewflow/components/CanvasInteractionContext";
import type { TransitionFlowEdge } from "@/features/qrewflow/types/workflow";

const TransitionEdge = memo(function TransitionEdge(props: EdgeProps<TransitionFlowEdge>) {
  const {
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    selected,
    data,
  } = props;
  const edges = useEdges<TransitionFlowEdge>();
  const {
    hoveredEdgeId,
    onEdgeActionsMouseEnter,
    onEdgeActionsMouseLeave,
    onEdgeContextMenu,
  } = useCanvasInteraction();
  const showLabel = hoveredEdgeId === id;
  const [path, labelX, labelY] = useMemo(() => {
    const [basePath, baseLabelX, baseLabelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });

    const centeredOffset = (group: TransitionFlowEdge[], edgeId: string, spacing: number) => {
      if (group.length < 2) return 0;
      const index = group.findIndex((edge) => edge.id === edgeId);
      return (index - (group.length - 1) / 2) * spacing;
    };
    const outgoing = edges
      .filter((edge) => edge.source === props.source)
      .sort((a, b) => a.id.localeCompare(b.id));
    const incoming = edges
      .filter((edge) => edge.target === props.target)
      .sort((a, b) => a.id.localeCompare(b.id));
    const parallel = edges
      .filter((edge) => edge.source === props.source && edge.target === props.target)
      .sort((a, b) => a.id.localeCompare(b.id));
    const curveOffset =
      (centeredOffset(outgoing, id, 24) + centeredOffset(incoming, id, 24)) / 2 +
      centeredOffset(parallel, id, 72);

    if (curveOffset === 0) return [basePath, baseLabelX, baseLabelY] as const;

    const coordinates = basePath.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number);
    if (!coordinates || coordinates.length !== 8) {
      throw new Error(`Could not calculate the Bezier route for transition "${id}".`);
    }

    const control1X = coordinates[2] + curveOffset;
    const control2X = coordinates[4] + curveOffset;
    const offsetPath =
      `M${coordinates[0]},${coordinates[1]} C${control1X},${coordinates[3]} ` +
      `${control2X},${coordinates[5]} ${coordinates[6]},${coordinates[7]}`;
    const offsetLabelX = baseLabelX + curveOffset * 0.75;
    return [offsetPath, offsetLabelX, baseLabelY] as const;
  }, [
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    edges,
    id,
    props.source,
    props.target,
  ]);
  const { setEdges } = useReactFlow();

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={props.markerEnd}
        style={props.style ?? { stroke: selected ? "#4f7ff0" : "#334155", strokeWidth: selected ? 2.5 : 2 }}
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={`nodrag nopan absolute z-[1000] flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-[10px] font-medium shadow-md transition-opacity ${
            showLabel
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          } ${
            selected
              ? "border-blue-200 bg-blue-50 text-blue-700"
              : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-700"
          }`}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)` }}
          onMouseEnter={() => onEdgeActionsMouseEnter(id)}
          onMouseLeave={onEdgeActionsMouseLeave}
          onClick={(event) => {
            event.stopPropagation();
            setEdges((current) => current.map((edge) => ({ ...edge, selected: edge.id === id })));
          }}
          onContextMenu={(event) => onEdgeContextMenu(event, id)}
          aria-label={`Transition ${data?.label ?? "Continue"}`}
        >
          <span>{data?.label ?? "Continue"}</span>
          <LockKeyhole size={10} className="text-slate-400" />
        </button>
      </EdgeLabelRenderer>
    </>
  );
});

export default TransitionEdge;
