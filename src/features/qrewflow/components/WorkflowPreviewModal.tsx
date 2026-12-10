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
  const [visitedNodeIds, setVisitedNodeIds] = useState<string[]>(() => initialNodeId ? [initialNodeId] : []);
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
    const width = Math.max(NODE_WIDTH + GRAPH_PADDING * 2, maxX - minX + NODE_WIDTH + GRAPH_PADDING * 2);
    const height = Math.max(NODE_HEIGHT + GRAPH_PADDING * 2, maxY - minY + NODE_HEIGHT + GRAPH_PADDING * 2);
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

  const advanceTo = useCallback((targetId: string) => {
    const validNextStep = edges.some(
      (edge) => edge.source === currentStateId && edge.target === targetId,
    );
    if (!validNextStep) return;
    setVisitedNodeIds((visited) => [...visited, targetId]);
  }, [currentStateId, edges]);

  const reset = () => {
    setVisitedNodeIds(initialNodeId ? [initialNodeId] : []);
  };

  const stepBack = () => {
    setVisitedNodeIds((visited) => visited.length > 1 ? visited.slice(0, -1) : visited);
  };

  return (
    <div
      className="fixed inset-0 z-[1260] grid place-items-center bg-slate-950/50 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="workflow-run-title"
        className="workflow-run-modal flex h-[min(90vh,960px)] w-[min(96vw,1440px)] min-h-[420px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-700 shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
              <Play size={16} />
            </span>
            <div className="min-w-0">
              <h2 id="workflow-run-title" className="text-sm font-bold text-slate-900">Run Graph</h2>
              <p className="truncate text-[11px] text-slate-500">{workflowName} · Step {stepCount}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="ghost" size="sm"
              type="button"
              onClick={stepBack}
              disabled={visitedNodeIds.length <= 1}
              className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              title="Go back one step"
            >
              Step Back
            </Button>
            <Button variant="ghost" size="sm"
              type="button"
              onClick={reset}
              className="flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw size={12} /> Reset
            </Button>
            <Button variant="ghost" size="sm"
              type="button"
              title="Close runner"
              aria-label="Close runner"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X size={15} />
            </Button>
          </div>
        </header>

        <div className={`relative min-h-0 flex-1 overflow-auto ${styles.previewCanvas}`}>
          {nodes.length > 0 && (
            <div
              className={`${styles.svgCanvas} relative mx-auto my-6`}
              style={{ "--local-w": `${graph.width}px`, "--local-h": `${graph.height}px` }}
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                viewBox={`0 0 ${graph.width} ${graph.height}`}
              >
                <defs>
                  <marker id="runner-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--accent-default)" />
                  </marker>
                  <marker id="runner-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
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
                const statusStyles = {
                  current:
                    "border-blue-600 bg-blue-50 text-slate-950 ring-4 ring-blue-300 shadow-[0_0_26px_rgba(37,99,235,0.42)]",
                  next:
                    "border-amber-500 bg-amber-50 text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.25)] hover:bg-amber-100 hover:shadow-lg focus-visible:ring-4 focus-visible:ring-amber-300",
                  future: "border-slate-300 bg-slate-100 text-slate-600",
                } as const;
                const statusLabels = {
                  current: "CURRENT",
                  next: "NEXT · CLICK TO ADVANCE",
                  future: "NOT REACHABLE YET",
                } as const;
                const stateTypeLabels = {
                  initial: "INITIAL",
                  intermediate: "INTERMEDIATE",
                  final: "FINAL",
                } as const;

                return (
                  <Button variant="ghost" size="sm"
                    key={node.id}
                    type="button"
                    disabled={!isAvailable}
                    onClick={() => advanceTo(node.id)}
                    aria-label={isAvailable ? `Advance to ${node.data.label}` : `${node.data.label}: ${statusLabels[status]}`}
                    className={`run-node-${status} absolute flex flex-col items-center justify-center rounded-xl border-2 px-4 py-2 text-center transition-colors disabled:cursor-default ${isAvailable ? "cursor-pointer" : ""} ${statusStyles[status]}`}
                    style={{ "--local-left": `${node.left}px`, "--local-top": `${node.top}px`, "--local-w": `${NODE_WIDTH}px`, "--local-h": `${NODE_HEIGHT}px` }}
                  >
                    <span className={`absolute left-2 top-2 rounded border px-1.5 py-0.5 text-[8px] font-bold tracking-wide ${
                      node.data.type === "initial"
                        ? "border-emerald-200 bg-emerald-100 text-emerald-900"
                        : node.data.type === "final"
                          ? "border-violet-200 bg-violet-100 text-violet-900"
                          : "border-blue-200 bg-blue-100 text-blue-900"
                    }`}>
                      {stateTypeLabels[node.data.type]}
                    </span>
                    <span className="mt-2 block max-w-full truncate text-[13px] font-semibold">
                      {node.data.label || "Untitled state"}
                    </span>
                    <span className={`run-status-pill-${status} mt-1.5 rounded-full px-2 py-0.5 text-[8px] font-bold tracking-wide ${
                      status === "current"
                        ? "bg-blue-600 text-white"
                        : status === "next"
                          ? "bg-amber-500 text-white"
                          : "bg-slate-200 text-slate-700"
                    }`}>
                      {statusLabels[status]}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}

          {!initialNodeId && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 shadow">
                Add an Initial state to run this graph.
              </p>
            </div>
          )}
          {nodes.length === 0 && (
            <div className="absolute inset-0 grid place-items-center text-sm text-slate-500">
              This workflow has no states to run.
            </div>
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 px-4 py-2.5 text-[10px] text-slate-600 sm:px-5">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-blue-600" /> Current</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-amber-500" /> Next · click to advance</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-slate-400" /> Not reachable yet</span>
          </span>
          {currentNode && <span className="shrink-0">Current: {currentNode.data.label}</span>}
        </footer>
      </section>
    </div>
  );
}
