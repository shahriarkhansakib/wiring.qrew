"use client";

import { Play, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui";
import { layoutWorkflow } from "@/features/qrewflow/lib/workflow";
import type { StateFlowNode, TransitionFlowEdge } from "@/features/qrewflow/types/workflow";
import styles from "./WorkflowPreviewModal.module.css";

const NODE_WIDTH = 240;
const NODE_HEIGHT = 86;
const GRAPH_PADDING = 80;

interface WorkflowPreviewModalProps {
  workflowName: string;
  nodes: StateFlowNode[];
  edges: TransitionFlowEdge[];
  onClose: () => void;
}

export default function WorkflowPreviewModal({
  workflowName,
  nodes,
  edges,
  onClose,
}: WorkflowPreviewModalProps) {
  const initialNodeId = nodes.find((node) => node.data.type === "initial")?.id ?? "";
  const [visitedNodeIds, setVisitedNodeIds] = useState<string[]>(() =>
    initialNodeId ? [initialNodeId] : [],
  );
  const currentStateId = visitedNodeIds.at(-1) ?? "";
  const stepCount = visitedNodeIds.length - 1;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const laidOutNodes = useMemo(() => layoutWorkflow(nodes, edges), [edges, nodes]);
  const graph = useMemo(() => {
    const minX = laidOutNodes.length ? Math.min(...laidOutNodes.map((node) => node.position.x)) : 0;
    const maxX = laidOutNodes.length ? Math.max(...laidOutNodes.map((node) => node.position.x)) : 0;
    const minY = laidOutNodes.length ? Math.min(...laidOutNodes.map((node) => node.position.y)) : 0;
    const maxY = laidOutNodes.length ? Math.max(...laidOutNodes.map((node) => node.position.y)) : 0;
    const width = Math.max(
      NODE_WIDTH + GRAPH_PADDING * 2,
      maxX - minX + NODE_WIDTH + GRAPH_PADDING * 2,
    );
    const height = Math.max(
      NODE_HEIGHT + GRAPH_PADDING * 2,
      maxY - minY + NODE_HEIGHT + GRAPH_PADDING * 2,
    );
    const positionedNodes = laidOutNodes.map((node) => ({
      ...node,
      left: node.position.x - minX + GRAPH_PADDING,
      top: node.position.y - minY + GRAPH_PADDING,
    }));
    return {
      width,
      height,
      nodes: positionedNodes,
      nodeById: new Map(positionedNodes.map((node) => [node.id, node])),
    };
  }, [laidOutNodes]);

  const availableNodeIds = useMemo(
    () => new Set(edges.filter((edge) => edge.source === currentStateId).map((edge) => edge.target)),
    [currentStateId, edges],
  );
  const currentNode = nodes.find((node) => node.id === currentStateId);

  const advanceTo = useCallback(
    (targetId: string) => {
      const validNextStep = edges.some(
        (edge) => edge.source === currentStateId && edge.target === targetId,
      );
      if (!validNextStep) return;
      setVisitedNodeIds((visited) => [...visited, targetId]);
    },
    [currentStateId, edges],
  );

  const reset = () => {
    setVisitedNodeIds(initialNodeId ? [initialNodeId] : []);
  };

  const stepBack = () => {
    setVisitedNodeIds((visited) => (visited.length > 1 ? visited.slice(0, -1) : visited));
  };

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-run-title"
        className={styles.dialog}
      >
        <header className={styles.header}>
          <div className={styles.headerTitleGroup}>
            <span className={styles.headerIcon}>
              <Play size={16} />
            </span>
            <div className={styles.headerMeta}>
              <h2 id="workflow-run-title" className={styles.title}>
                Run Graph
              </h2>
              <p className={styles.subtitle}>
                {workflowName} · Step {stepCount}
              </p>
            </div>
          </div>
          <div className={styles.headerActions}>
            <Button
              variant="secondary" size="sm" type="button"
              onClick={stepBack} disabled={visitedNodeIds.length <= 1} title="Go back one step"
            >
              Step Back
            </Button>
            <Button variant="secondary" size="sm" type="button" onClick={reset}>
              <RotateCcw size={12} /> Reset
            </Button>
            <Button
              variant="ghost" size="sm" iconOnly type="button"
              title="Close runner" aria-label="Close runner" onClick={onClose}
            >
              <X size={15} />
            </Button>
          </div>
        </header>

        <div className={styles.previewCanvas}>
          {nodes.length > 0 && (
            <div
              className={styles.svgCanvas}
              style={{ "--local-w": `${graph.width}px`, "--local-h": `${graph.height}px` }}
            >
              <svg
                aria-hidden="true"
                className={styles.edgesSvg}
                viewBox={`0 0 ${graph.width} ${graph.height}`}
              >
                <defs>
                  <marker
                    id="runner-arrow-active"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent-default)" />
                  </marker>
                  <marker
                    id="runner-arrow-muted"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--text-muted)" />
                  </marker>
                </defs>
                {edges.map((edge) => {
                  const source = graph.nodeById.get(edge.source);
                  const target = graph.nodeById.get(edge.target);
                  if (!source || !target) return null;
                  const active = edge.source === currentStateId;
                  const sourceCenterX = source.left + NODE_WIDTH / 2;
                  const sourceCenterY = source.top + NODE_HEIGHT / 2;
                  const targetCenterX = target.left + NODE_WIDTH / 2;
                  const targetCenterY = target.top + NODE_HEIGHT / 2;
                  const dx = targetCenterX - sourceCenterX;
                  const dy = targetCenterY - sourceCenterY;

                  const isSameNode = edge.source === edge.target;
                  const isSideRow = Math.abs(dy) < NODE_HEIGHT * 0.7;
                  const isUpwardLoopSameCol = !isSameNode && dy < 0 && Math.abs(dx) < NODE_WIDTH * 0.6;
                  const isWideDiagonalOrBack =
                    !isSameNode &&
                    (isSideRow ||
                      dy < 0 ||
                      (Math.abs(dx) >= NODE_WIDTH * 0.95 && Math.abs(dx) >= dy * 0.95));

                  let sourceX = sourceCenterX;
                  let sourceY = source.top + NODE_HEIGHT;
                  let targetX = targetCenterX;
                  let targetY = target.top;
                  let c1x = sourceX;
                  let c1y = (sourceY + targetY) / 2;
                  let c2x = targetX;
                  let c2y = (sourceY + targetY) / 2;

                  if (isSameNode) {
                    sourceX = source.left + NODE_WIDTH;
                    sourceY = sourceCenterY - 10;
                    targetX = target.left + NODE_WIDTH;
                    targetY = sourceCenterY + 10;
                    c1x = sourceX + 64;
                    c1y = sourceY - 24;
                    c2x = targetX + 64;
                    c2y = targetY + 24;
                  } else if (isUpwardLoopSameCol) {
                    sourceX = source.left + NODE_WIDTH;
                    sourceY = sourceCenterY;
                    targetX = target.left + NODE_WIDTH;
                    targetY = targetCenterY;
                    const bulge = Math.max(72, Math.abs(dy) * 0.35);
                    c1x = sourceX + bulge;
                    c1y = sourceY;
                    c2x = targetX + bulge;
                    c2y = targetY;
                  } else if (isWideDiagonalOrBack) {
                    const targetIsRight = dx >= 0;
                    const useSideSource = isSideRow || dy < 0 || Math.abs(dx) >= NODE_WIDTH * 1.15;
                    sourceX = useSideSource
                      ? targetIsRight
                        ? source.left + NODE_WIDTH
                        : source.left
                      : sourceCenterX;
                    sourceY = useSideSource ? sourceCenterY : source.top + NODE_HEIGHT;
                    targetX = targetIsRight ? target.left : target.left + NODE_WIDTH;
                    targetY = targetCenterY;

                    const horizOffset = Math.max(48, Math.abs(targetX - sourceX) * 0.45);
                    const vertOffset = Math.max(40, Math.abs(targetY - sourceY) * 0.45);
                    c1x = useSideSource
                      ? sourceX + (targetIsRight ? horizOffset : -horizOffset)
                      : sourceX;
                    c1y = useSideSource ? sourceY : sourceY + vertOffset;
                    c2x = targetX + (targetIsRight ? -horizOffset : horizOffset);
                    c2y = targetY;
                  } else {
                    const middleY = (sourceY + targetY) / 2;
                    c1x = sourceX;
                    c1y = middleY;
                    c2x = targetX;
                    c2y = middleY;
                  }

                  const labelX = 0.125 * sourceX + 0.375 * c1x + 0.375 * c2x + 0.125 * targetX;
                  const labelY = 0.125 * sourceY + 0.375 * c1y + 0.375 * c2y + 0.125 * targetY;
                  const label = edge.data?.label?.trim();
                  const labelWidth = Math.max(76, Math.min(210, (label?.length ?? 0) * 6 + 22));

                  return (
                    <g key={edge.id}>
                      <path
                        d={`M ${sourceX} ${sourceY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${targetX} ${targetY}`}
                        fill="none"
                        stroke={active ? "var(--accent-default)" : "var(--text-muted)"}
                        strokeWidth={active ? 3 : 2}
                        opacity={active ? 1 : 0.6}
                        markerEnd={`url(#runner-arrow-${active ? "active" : "muted"})`}
                      />
                      {label && (
                        <g transform={`translate(${labelX}, ${labelY})`}>
                          <rect
                            x={-labelWidth / 2}
                            y={-11}
                            width={labelWidth}
                            height={22}
                            rx={6}
                            fill={active ? "var(--accent-subtle)" : "var(--bg-surface)"}
                            stroke={active ? "var(--accent-border)" : "var(--border-default)"}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={active ? "var(--text-link)" : "var(--text-secondary)"}
                            fontSize="10"
                            fontWeight={active ? "600" : "400"}
                          >
                            {label}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>

              {graph.nodes.map((node) => {
                const isCurrent = node.id === currentStateId;
                const isAvailable = availableNodeIds.has(node.id);
                const status = isCurrent ? "current" : isAvailable ? "next" : "future";
                const nodeStatusClass = status === "current" ? styles.nodeCurrent : status === "next" ? styles.nodeNext : styles.nodeFuture;
                const statusPillClass = status === "current" ? styles.statusPillCurrent : status === "next" ? styles.statusPillNext : styles.statusPillFuture;
                const typeBadgeClass = node.data.type === "initial" ? styles.typeInitial : node.data.type === "final" ? styles.typeFinal : styles.typeIntermediate;
                const statusLabels = { current: "CURRENT", next: "NEXT · CLICK TO ADVANCE", future: "NOT REACHABLE YET" } as const;
                const stateTypeLabels = { initial: "INITIAL", intermediate: "INTERMEDIATE", final: "FINAL" } as const;

                return (
                  <Button
                    variant="ghost" size="sm" key={node.id} type="button"
                    disabled={!isAvailable} onClick={() => advanceTo(node.id)}
                    aria-label={isAvailable ? `Advance to ${node.data.label}` : `${node.data.label}: ${statusLabels[status]}`}
                    className={`${styles.nodeButton} ${nodeStatusClass}`}
                    style={{ "--local-left": `${node.left}px`, "--local-top": `${node.top}px`, "--local-w": `${NODE_WIDTH}px`, "--local-h": `${NODE_HEIGHT}px` }}
                  >
                    <span className={`${styles.typeBadge} ${typeBadgeClass}`}>{stateTypeLabels[node.data.type]}</span>
                    <span className={styles.nodeLabel}>{node.data.label || "Untitled state"}</span>
                    <span className={`${styles.statusPill} ${statusPillClass}`}>{statusLabels[status]}</span>
                  </Button>
                );
              })}
            </div>
          )}

          {!initialNodeId && (
            <div className={styles.warningOverlay}>
              <p className={styles.warningBanner}>Add an Initial state to run this graph.</p>
            </div>
          )}
          {nodes.length === 0 && (
            <div className={styles.emptyOverlay}>This workflow has no states to run.</div>
          )}
        </div>

        <footer className={styles.footer}>
          <span className={styles.legend}>
            <span className={styles.legendItem}>
              <i className={`${styles.legendDot} ${styles.legendDotCurrent}`} /> Current
            </span>
            <span className={styles.legendItem}>
              <i className={`${styles.legendDot} ${styles.legendDotNext}`} /> Next · click to advance
            </span>
            <span className={styles.legendItem}>
              <i className={`${styles.legendDot} ${styles.legendDotFuture}`} /> Not reachable yet
            </span>
          </span>
          {currentNode && (
            <span className={styles.currentStateFooter}>Current: {currentNode.data.label}</span>
          )}
        </footer>
      </section>
    </div>
  );
}
