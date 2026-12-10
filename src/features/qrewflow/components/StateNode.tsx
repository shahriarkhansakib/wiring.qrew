"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import { useCanvasInteraction } from "@/features/qrewflow/components/CanvasInteractionContext";
import type { StateFlowNode } from "@/features/qrewflow/types/workflow";
import styles from "./StateNode.module.css";

const stateStyles = {
  initial: {
    handle: "!bg-emerald-500",
  },
  intermediate: {
    handle: "!bg-blue-500",
  },
  final: {
    handle: "!bg-violet-500",
  },
};

const StateNode = memo(function StateNode({ id, data, selected }: NodeProps<StateFlowNode>) {
  const style = stateStyles[data.type];
  const { pendingSource, selectedNodeId, onHandleClick } = useCanvasInteraction();
  const isPendingSource = pendingSource?.nodeId === id && pendingSource.handleId === "source";
  const isSelected = selected || selectedNodeId === id;

  return (
    <div
      data-state-type={data.type}
      data-selected={isSelected ? "true" : undefined}
      className={`${styles.stateNode} flex min-h-14 w-[220px] items-center justify-center rounded-lg px-4 py-3 text-center transition-all ${
        isSelected
          ? "border-[4px] shadow-[0_8px_20px_rgba(15,23,42,0.18)]"
          : "border-2 shadow-[0_4px_12px_rgba(20,35,60,0.1)]"
      }`}
    >
      <Handle
        id="target"
        type="target"
        position={Position.Top}
        className={`nodrag !h-3 !w-3 !border-2 !border-white ${style.handle}`}
        onClick={(event) => {
          event.stopPropagation();
          onHandleClick(id, "target", "target");
        }}
        aria-label={`Connect to ${data.label}`}
      />
      <p className={`truncate text-[14px] leading-5 text-current ${isSelected ? "font-bold" : "font-medium"}`}>{data.label || "Untitled state"}</p>
      <Handle
        id="source"
        type="source"
        position={Position.Bottom}
        className={`nodrag !h-3 !w-3 !border-2 !border-white ${style.handle} ${isPendingSource ? "!h-4 !w-4 !ring-4 !ring-blue-300 !ring-offset-2 !ring-offset-white" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          onHandleClick(id, "source", "source");
        }}
        aria-label={`Connect from ${data.label}`}
      />
    </div>
  );
});

export default StateNode;
