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
  const [path, markerPath, labelX, labelY] = useMemo(() => {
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

    const activePath = (() => {
      if (curveOffset === 0) return basePath;
      const coordinates = basePath.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number);
      if (!coordinates || coordinates.length !== 8) {
        throw new Error(`Could not calculate the Bezier route for transition "${id}".`);
      }
      const control1X = coordinates[2] + curveOffset;
      const control2X = coordinates[4] + curveOffset;
      return (
        `M${coordinates[0]},${coordinates[1]} C${control1X},${coordinates[3]} ` +
        `${control2X},${coordinates[5]} ${coordinates[6]},${coordinates[7]}`
      );
    })();

    const coords = activePath.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)?.map(Number);
    const shortenedPath = (() => {
      if (!coords || coords.length !== 8) return activePath;
      const [x0, y0, x1, y1, x2, y2, x3, y3] = coords;
      const approxLen = Math.hypot(x3 - x0, y3 - y0);
      const t = Math.max(0.76, Math.min(0.92, 1 - 26 / Math.max(approxLen, 80)));
      const lerp = (a: number, b: number) => a + (b - a) * t;
      const q0x = lerp(x0, x1);
      const q0y = lerp(y0, y1);
      const q1x = lerp(x1, x2);
      const q1y = lerp(y1, y2);
      const q2x = lerp(x2, x3);
      const q2y = lerp(y2, y3);
      const r0x = lerp(q0x, q1x);
      const r0y = lerp(q0y, q1y);
      const r1x = lerp(q1x, q2x);
      const r1y = lerp(q1y, q2y);
      const endX = lerp(r0x, r1x);
      const endY = lerp(r0y, r1y);
      return `M${x0},${y0} C${q0x},${q0y} ${r0x},${r0y} ${endX},${endY}`;
    })();

    const offsetLabelX = curveOffset === 0 ? baseLabelX : baseLabelX + curveOffset * 0.75;
    return [activePath, shortenedPath, offsetLabelX, baseLabelY] as const;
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
        style={props.style ?? { stroke: selected ? "#4f7ff0" : "#334155", strokeWidth: selected ? 2.5 : 2 }}
      />
      <path
        d={markerPath}
        fill="none"
        stroke="transparent"
        markerEnd={props.markerEnd}
        className="pointer-events-none"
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
