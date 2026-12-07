"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, Input, Modal } from "@/components/ui";
import { QrewIcon } from "@/components/ui/Icons";
import type { ExpenseRecord } from "@/lib/types";
import { AmountPointLineStage } from "./AmountPointLineStage";
import {
  buildAmountSplitBuckets,
  formatCompactCurrency,
  formatTotalCurrency,
  getAmountExtent,
  getNumericAmount,
  sanitizeSplitPoints,
} from "./grouping";
import "./table-modals.css";

interface AmountSplitModalProps {
  open: boolean;
  rows: ExpenseRecord[];
  initialPoints: number[];
  onClose: () => void;
  onApply: (nextPoints: number[]) => void;
}

const SEGMENT_CLASS_NAMES = [
  "qrew-tbl-split-color-0",
  "qrew-tbl-split-color-1",
  "qrew-tbl-split-color-2",
  "qrew-tbl-split-color-3",
  "qrew-tbl-split-color-4",
  "qrew-tbl-split-color-5",
];

function AmountSplitBody({
  rows,
  draftPoints,
  setDraftPoints,
}: {
  rows: ExpenseRecord[];
  draftPoints: number[];
  setDraftPoints: React.Dispatch<React.SetStateAction<number[]>>;
}) {
  const { minAmt, maxAmt } = useMemo(() => getAmountExtent(rows), [rows]);
  const span = Math.max(0, maxAmt - minAmt);
  const canSplit = rows.length > 0 && span > 1;

  const [pointInput, setPointInput] = useState("");
  const [inputHint, setInputHint] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);

  const recordAmounts = useMemo(() => rows.map(getNumericAmount), [rows]);
  const previewBuckets = useMemo(() => buildAmountSplitBuckets(rows, draftPoints, "asc"), [rows, draftPoints]);

  const toPercent = (val: number) => (span > 0 ? Math.max(0, Math.min(100, ((val - minAmt) / span) * 100)) : 0);

  const valueFromClientX = useCallback(
    (clientX: number): number | null => {
      const track = trackRef.current;
      if (!track || !canSplit) return null;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const minValid = Math.ceil(minAmt + 1);
      const maxValid = Math.floor(maxAmt - 1);
      if (maxValid < minValid) return null;
      return Math.max(minValid, Math.min(maxValid, Math.round(minAmt + frac * span)));
    },
    [canSplit, minAmt, maxAmt, span]
  );

  useEffect(() => {
    if (dragIdx === null) return;

    const handleMove = (e: MouseEvent) => {
      const nextVal = valueFromClientX(e.clientX);
      if (nextVal === null) return;
      justDraggedRef.current = true;
      setDraftPoints((prev) => {
        const current = prev[dragIdx];
        if (current === undefined) return prev;
        let resolved = nextVal;
        const others = prev.filter((_, idx) => idx !== dragIdx);
        while (others.some((p) => Math.abs(p - resolved) < 1) && resolved < Math.floor(maxAmt - 1)) {
          resolved += 1;
        }
        while (others.some((p) => Math.abs(p - resolved) < 1) && resolved > Math.ceil(minAmt + 1)) {
          resolved -= 1;
        }
        if (others.some((p) => Math.abs(p - resolved) < 0.01)) return prev;
        const updated = [...others, resolved].sort((a, b) => a - b);
        const newIdx = updated.indexOf(resolved);
        if (newIdx !== -1 && newIdx !== dragIdx) {
          setDragIdx(newIdx);
        }
        return updated;
      });
    };

    const handleUp = () => {
      setDragIdx(null);
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 60);
    };

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [dragIdx, valueFromClientX, minAmt, maxAmt, setDraftPoints]);

  const addPointValue = (rawVal: number) => {
    if (!canSplit) return;
    const val = Math.round(rawVal * 100) / 100;
    if (!Number.isFinite(val) || val <= minAmt + 0.001 || val >= maxAmt - 0.001) {
      setInputHint(`Enter an amount strictly between ${formatCompactCurrency(minAmt)} and ${formatCompactCurrency(maxAmt)}.`);
      return;
    }
    if (draftPoints.some((p) => Math.abs(p - val) < 0.01)) {
      setInputHint(`${formatCompactCurrency(val)} is already a split point.`);
      return;
    }
    setInputHint(null);
    setDraftPoints((prev) => sanitizeSplitPoints([...prev, val], minAmt, maxAmt));
  };

  const applyEqualParts = (parts: number) => {
    if (!canSplit || parts <= 1) {
      setDraftPoints([]);
      setInputHint(null);
      return;
    }
    const pts: number[] = [];
    for (let i = 1; i < parts; i++) {
      pts.push(Math.round(minAmt + (span * i) / parts));
    }
    setDraftPoints(sanitizeSplitPoints(pts, minAmt, maxAmt));
    setInputHint(null);
  };

  const bounds = [minAmt, ...draftPoints, maxAmt];

  return (
    <div id="amount-split-modal" className="qrew-tbl-split-scroll">
      <p className="qrew-tbl-split-subtitle">
        Click anywhere on the line below to add split points, drag markers to adjust values, or divide into equal folders. Each division creates a dedicated folder in Tree &amp; Folder views.
      </p>

      <div className="qrew-tbl-split-summary-grid">
        <div className="qrew-tbl-split-stat-card">
          <span className="qrew-tbl-split-stat-label">Amount Range</span>
          <span className="qrew-tbl-split-stat-val">
            {rows.length === 0 ? "$0" : `${formatCompactCurrency(minAmt)} – ${formatCompactCurrency(maxAmt)}`}
          </span>
        </div>
        <div className="qrew-tbl-split-stat-card">
          <span className="qrew-tbl-split-stat-label">Split Points</span>
          <span className="qrew-tbl-split-stat-val" id="split-summary-count">
            {draftPoints.length}
          </span>
        </div>
        <div className="qrew-tbl-split-stat-card is-accent">
          <span className="qrew-tbl-split-stat-label">Folders Created</span>
          <span className="qrew-tbl-split-stat-val" id="split-summary-folders">
            {rows.length === 0 ? 0 : draftPoints.length + 1}
          </span>
        </div>
      </div>

      {!canSplit ? (
        <div className="qrew-tbl-nested-empty-card">
          Add at least two records with different amounts (more than $1 apart) to configure split points.
        </div>
      ) : (
        <>
          <AmountPointLineStage
            minAmt={minAmt}
            maxAmt={maxAmt}
            span={span}
            bounds={bounds}
            draftPoints={draftPoints}
            recordAmounts={recordAmounts}
            dragIdx={dragIdx}
            trackRef={trackRef}
            justDraggedRef={justDraggedRef}
            segmentClassNames={SEGMENT_CLASS_NAMES}
            toPercent={toPercent}
            valueFromClientX={valueFromClientX}
            onStartDrag={(idx) => setDragIdx(idx)}
            onAddPointValue={addPointValue}
            onRemovePointAt={(idx) => setDraftPoints((prev) => prev.filter((_, i) => i !== idx))}
          />

          <div className="qrew-tbl-split-controls-row">
            <div className="qrew-tbl-split-input-group">
              <Input
                type="number"
                step="any"
                size="sm"
                id="split-point-input"
                containerClassName="qrew-tbl-split-input-wrap"
                placeholder={`e.g. ${Math.round(minAmt + span * 0.3)}`}
                min={minAmt + 1}
                max={maxAmt - 1}
                value={pointInput}
                onChange={(e) => {
                  setPointInput(e.target.value);
                  if (inputHint) setInputHint(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const parsed = Number(pointInput.trim());
                    if (!pointInput.trim() || Number.isNaN(parsed)) {
                      setInputHint("Type a valid amount first.");
                      return;
                    }
                    addPointValue(parsed);
                    if (Number.isFinite(parsed) && parsed > minAmt && parsed < maxAmt) {
                      setPointInput("");
                    }
                  }
                }}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                id="btn-add-split-point"
                onClick={() => {
                  const parsed = Number(pointInput.trim());
                  if (!pointInput.trim() || Number.isNaN(parsed)) {
                    setInputHint("Type a valid amount first.");
                    return;
                  }
                  addPointValue(parsed);
                  if (
                    Number.isFinite(parsed) &&
                    parsed > minAmt &&
                    parsed < maxAmt &&
                    !draftPoints.some((p) => Math.abs(p - parsed) < 0.01)
                  ) {
                    setPointInput("");
                  }
                }}
              >
                + Add Point
              </Button>
            </div>

            <div className="qrew-tbl-split-presets">
              {[1, 2, 3, 4].map((count) => (
                <Button
                  key={count}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="qrew-tbl-split-preset-btn"
                  onClick={() => applyEqualParts(count)}
                >
                  {count === 1 ? "1 Folder" : `${count} Equal`}
                </Button>
              ))}
            </div>
          </div>

          {inputHint ? <div className="qrew-tbl-split-hint">{inputHint}</div> : null}

          <div className="qrew-tbl-split-chips-row" id="split-point-chips">
            {draftPoints.length === 0 ? (
              <span className="qrew-tbl-split-empty-note">
                No split points added — records stay in 1 combined folder ({formatCompactCurrency(minAmt)} –{" "}
                {formatCompactCurrency(maxAmt)}).
              </span>
            ) : (
              draftPoints.map((pt, idx) => (
                <span key={`${pt}-${idx}`} className="qrew-tbl-split-chip">
                  <span>
                    Split {idx + 1}: {formatCompactCurrency(pt)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="qrew-tbl-split-chip-remove"
                    aria-label={`Remove ${formatCompactCurrency(pt)}`}
                    onClick={() => setDraftPoints((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <QrewIcon name="close" size={11} />
                  </Button>
                </span>
              ))
            )}
          </div>

          <div>
            <div className="qrew-tbl-split-preview-head">Resulting Folders ({previewBuckets.length})</div>
            <div className="qrew-tbl-split-preview-list" id="split-folder-preview">
              {previewBuckets.map((b, idx) => (
                <div key={b.key} className="qrew-tbl-split-preview-card">
                  <div className="qrew-tbl-split-preview-top">
                    <span
                      className={`qrew-tbl-split-preview-swatch ${SEGMENT_CLASS_NAMES[idx % SEGMENT_CLASS_NAMES.length]}`}
                    />
                    <span>{b.label}</span>
                  </div>
                  <div className="qrew-tbl-split-preview-meta">
                    <span>
                      {b.recordCount} {b.recordCount === 1 ? "record" : "records"}
                    </span>
                    <strong>{formatTotalCurrency(b.totalAmount)}</strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** Interactive modal dialog for configuring Amount folder split points along a visual range bar. */
export function AmountSplitModal({
  open,
  rows,
  initialPoints,
  onClose,
  onApply,
}: AmountSplitModalProps) {
  const { minAmt, maxAmt } = useMemo(() => getAmountExtent(rows), [rows]);
  const [draftPoints, setDraftPoints] = useState<number[]>(() => sanitizeSplitPoints(initialPoints, minAmt, maxAmt));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Amount Folder Split Points"
      size="lg"
      bareBody
      footer={
        <div className="qrew-tbl-modal-footer">
          <Button
            type="button"
            variant="secondary"
            id="btn-reset-amount-splits"
            disabled={draftPoints.length === 0}
            onClick={() => setDraftPoints([])}
          >
            Reset (1 Folder)
          </Button>
          <div className="qrew-tbl-modal-footer-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              id="btn-apply-amount-splits"
              onClick={() => onApply(draftPoints)}
            >
              Apply Folders
            </Button>
          </div>
        </div>
      }
    >
      <AmountSplitBody
        rows={rows}
        draftPoints={draftPoints}
        setDraftPoints={setDraftPoints}
      />
    </Modal>
  );
}
