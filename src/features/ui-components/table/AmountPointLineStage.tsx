"use client";

import React from "react";
import { Button } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { formatCompactCurrency } from "./grouping";

interface AmountPointLineStageProps {
  minAmt: number;
  maxAmt: number;
  span: number;
  bounds: number[];
  draftPoints: number[];
  recordAmounts: number[];
  dragIdx: number | null;
  trackRef: React.RefObject<HTMLDivElement | null>;
  justDraggedRef: React.RefObject<boolean>;
  segmentClassNames: string[];
  toPercent: (val: number) => number;
  valueFromClientX: (clientX: number) => number | null;
  onStartDrag: (idx: number) => void;
  onAddPointValue: (val: number) => void;
  onRemovePointAt: (idx: number) => void;
}

/** Interactive point-line range track with clickable split placement and draggable pins. */
export function AmountPointLineStage({
  minAmt,
  maxAmt,
  span,
  bounds,
  draftPoints,
  recordAmounts,
  dragIdx,
  trackRef,
  justDraggedRef,
  segmentClassNames,
  toPercent,
  valueFromClientX,
  onStartDrag,
  onAddPointValue,
  onRemovePointAt,
}: AmountPointLineStageProps) {
  return (
    <div className="qrew-tbl-pointline-card">
      <div className="qrew-tbl-pointline-stage">
        <div className="qrew-tbl-pointline-markers">
          {draftPoints.map((pt, idx) => (
            <div
              key={`${pt}-${idx}`}
              className={`qrew-tbl-pointline-marker${dragIdx === idx ? " is-dragging" : ""}`}
              data-split-val={pt}
              style={{ "--local-left": `${toPercent(pt)}%` }}
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest("[data-split-remove]")) return;
                e.preventDefault();
                e.stopPropagation();
                onStartDrag(idx);
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="qrew-tbl-pointline-pill">
                <span>{formatCompactCurrency(pt)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="qrew-tbl-pill-remove"
                  data-split-remove="true"
                  aria-label={`Remove split at ${formatCompactCurrency(pt)}`}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePointAt(idx);
                  }}
                >
                  <QrewIcon name="close" size={11} />
                </Button>
              </div>
              <div className="qrew-tbl-pointline-stem" />
              <div className="qrew-tbl-pointline-knob" />
            </div>
          ))}
        </div>

        <div
          className="qrew-tbl-pointline-hitarea"
          id="amount-pointline-hitarea"
          title="Click on the line to add a split point"
          onClick={(e) => {
            if (justDraggedRef.current) return;
            if ((e.target as HTMLElement).closest("[data-split-val]")) return;
            const clickedVal = valueFromClientX(e.clientX);
            if (clickedVal !== null) {
              onAddPointValue(clickedVal);
            }
          }}
        >
          <div className="qrew-tbl-pointline-track" ref={trackRef} id="amount-pointline-track">
            <div className="qrew-tbl-pointline-segments">
              {bounds.slice(0, -1).map((start, idx) => {
                const end = bounds[idx + 1];
                const leftPct = toPercent(start);
                const widthPct = Math.max(0.5, toPercent(end) - leftPct);
                return (
                  <div
                    key={idx}
                    className={`qrew-tbl-pointline-segment ${segmentClassNames[idx % segmentClassNames.length]}`}
                    style={{ "--local-left": `${leftPct}%`, "--local-width": `${widthPct}%` }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className="qrew-tbl-pointline-dots" aria-hidden="true">
          {recordAmounts.map((amt, idx) => (
            <span
              key={idx}
              className="qrew-tbl-pointline-dot"
              style={{ "--local-left": `${toPercent(amt)}%` }}
            />
          ))}
        </div>

        <div className="qrew-tbl-pointline-scale">
          <span className="qrew-tbl-pointline-tick is-start">{formatCompactCurrency(minAmt)}</span>
          <span className="qrew-tbl-pointline-tick" style={{ "--local-left": "25%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.25))}
          </span>
          <span className="qrew-tbl-pointline-tick" style={{ "--local-left": "50%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.5))}
          </span>
          <span className="qrew-tbl-pointline-tick" style={{ "--local-left": "75%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.75))}
          </span>
          <span className="qrew-tbl-pointline-tick is-end">{formatCompactCurrency(maxAmt)}</span>
        </div>
      </div>
    </div>
  );
}
