"use client";

import React from "react";
import { Button } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import { formatCompactCurrency } from "./grouping";
import styles from "./TableModals.module.css";

interface AmountPointLineStageProps {
  minAmt: number;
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
    <div className={styles.pointlineCard}>
      <div className={styles.pointlineStage}>
        <div className={styles.pointlineMarkers}>
          {draftPoints.map((pt, idx) => (
            <div
              key={`${pt}-${idx}`}
              className={`${styles.pointlineMarker}${dragIdx === idx ? ` ${styles.pointlineMarkerDragging}` : ""}`}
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
              <div className={styles.pointlinePill}>
                <span>{formatCompactCurrency(pt)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={styles.pillRemove}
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
              <div className={styles.pointlineStem} />
              <div className={styles.pointlineKnob} />
            </div>
          ))}
        </div>

        <div
          className={styles.pointlineHitarea}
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
          <div className={styles.pointlineTrack} ref={trackRef} id="amount-pointline-track">
            <div className={styles.pointlineSegments}>
              {bounds.slice(0, -1).map((start, idx) => {
                const end = bounds[idx + 1];
                const leftPct = toPercent(start);
                const widthPct = Math.max(0.5, toPercent(end) - leftPct);
                return (
                  <div
                    key={idx}
                    className={`${styles.pointlineSegment} ${segmentClassNames[idx % segmentClassNames.length]}`}
                    style={{
                      "--local-left": `${leftPct}%`,
                      "--local-width": `${widthPct}%`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className={styles.pointlineDots} aria-hidden="true">
          {recordAmounts.map((amt, idx) => (
            <span
              key={idx}
              className={styles.pointlineDot}
              style={{ "--local-left": `${toPercent(amt)}%` }}
            />
          ))}
        </div>

        <div className={styles.pointlineScale}>
          <span className={`${styles.pointlineTick} ${styles.pointlineTickStart}`} title="Minus infinity">
            −∞
          </span>
          <span className={styles.pointlineTick} style={{ "--local-left": "25%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.25))}
          </span>
          <span className={styles.pointlineTick} style={{ "--local-left": "50%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.5))}
          </span>
          <span className={styles.pointlineTick} style={{ "--local-left": "75%" }}>
            {formatCompactCurrency(Math.round(minAmt + span * 0.75))}
          </span>
          <span className={`${styles.pointlineTick} ${styles.pointlineTickEnd}`} title="Plus infinity">
            +∞
          </span>
        </div>
      </div>
    </div>
  );
}
