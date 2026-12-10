"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import { useCanvasInteraction } from "@/features/qrewflow/components/CanvasInteractionContext";
import type { StateFlowNode } from "@/features/qrewflow/types/workflow";
import styles from "./StateNode.module.css";

const handleStyleClass = {
  initial: styles.handleInitial,
  intermediate: styles.handleIntermediate,
  final: styles.handleFinal,
} as const;

const StateNode = memo(function StateNode({ id, data, selected }: NodeProps<StateFlowNode>) {
  const handleToneClass = handleStyleClass[data.type];
  const { pendingSource, selectedNodeId, onHandleClick } = useCanvasInteraction();
  const isPendingSource = pendingSource?.nodeId === id && pendingSource.handleId === "source";
  const isSelected = selected || selectedNodeId === id;

  return (
    <div
      data-state-type={data.type}
      data-selected={isSelected ? "true" : undefined}
      className={styles.stateNode}
    >
      <Handle
        id="target"
        type="target"
        position={Position.Top}
        className={`nodrag ${styles.handle} ${handleToneClass}`}
        onClick={(event) => {
          event.stopPropagation();
          onHandleClick(id, "target", "target");
        }}
        aria-label={`Connect to ${data.label}`}
      />
      <p className={styles.label}>{data.label || "Untitled state"}</p>
      <Handle
        id="source"
        type="source"
        position={Position.Bottom}
        className={`nodrag ${styles.handle} ${handleToneClass} ${
          isPendingSource ? styles.handlePending : ""
        }`}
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
