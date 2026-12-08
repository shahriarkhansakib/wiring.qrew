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
  const dataSpan = Math.max(0, maxAmt - minAmt);

  // Track extends slightly below/above observed data and split points to represent (-Infinity, +Infinity)
  const rawLow = rows.length > 0 ? Math.min(minAmt, ...draftPoints) : Math.min(0, ...draftPoints);
  const rawHigh = rows.length > 0 ? Math.max(maxAmt, ...draftPoints) : Math.max(100, ...draftPoints);
  const rawSpread = Math.max(100, rawHigh - rawLow);
  const tailPad = Math.max(20, Math.round(rawSpread * 0.14));
  const lineMin = Math.floor(rawLow - tailPad);
  const lineMax = Math.ceil(rawHigh + tailPad);
  const lineSpan = Math.max(1, lineMax - lineMin);

  const [pointInput, setPointInput] = useState("");
  const [inputHint, setInputHint] = useState<string | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const justDraggedRef = useRef(false);

  const recordAmounts = useMemo(() => rows.map(getNumericAmount), [rows]);
  const previewBuckets = useMemo(() => buildAmountSplitBuckets(rows, draftPoints, "asc"), [rows, draftPoints]);

  const toPercent = (val: number) => Math.max(0, Math.min(100, ((val - lineMin) / lineSpan) * 100));

  const valueFromClientX = useCallback(
    (clientX: number): number | null => {
      const track = trackRef.current;
      if (!track) return null;
      const rect = track.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.round(lineMin + frac * lineSpan);
    },
    [lineMin, lineSpan]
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
        while (others.some((p) => Math.abs(p - resolved) < 1) && resolved < lineMax) {
          resolved += 1;
        }
        while (others.some((p) => Math.abs(p - resolved) < 1) && resolved > lineMin) {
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
  }, [dragIdx, valueFromClientX, lineMin, lineMax, setDraftPoints]);

  const addPointValue = (rawVal: number): boolean => {
    const val = Math.round(rawVal * 100) / 100;
    if (!Number.isFinite(val)) {
      setInputHint("Enter a valid numeric amount (negative, zero, or positive).");
      return false;
    }
    if (draftPoints.some((p) => Math.abs(p - val) < 0.01)) {
      setInputHint(`${formatCompactCurrency(val)} is already a split point.`);
      return false;
    }
    setInputHint(null);
    setDraftPoints((prev) => sanitizeSplitPoints([...prev, val]));
    return true;
  };

  const applyEqualParts = (parts: number) => {
    if (parts <= 1) {
      setDraftPoints([]);
      setInputHint(null);
      return;
    }
    if (dataSpan <= 0) {
      const center = rows.length > 0 ? minAmt : 0;
      const pts: number[] = [];
      for (let i = 1; i < parts; i++) {
        pts.push(Math.round(center + (i - parts / 2) * 50));
      }
      setDraftPoints(sanitizeSplitPoints(pts));
      setInputHint(null);
      return;
    }
    const pts: number[] = [];
    for (let i = 1; i < parts; i++) {
      pts.push(Math.round(minAmt + (dataSpan * i) / parts));
    }
    setDraftPoints(sanitizeSplitPoints(pts));
    setInputHint(null);
  };

  const bounds = [lineMin, ...draftPoints, lineMax];

  return (
    <div id="amount-split-modal" className="qrew-tbl-split-scroll">
      <p className="qrew-tbl-split-subtitle">
        Ranges cover −∞ to +∞ continuously with no gaps or overlaps. Click the line, drag markers, or enter any boundary (negative, zero, or positive).
      </p>

      <div className="qrew-tbl-split-summary-grid">
        <div className="qrew-tbl-split-stat-card">
          <span className="qrew-tbl-split-stat-label">Data Range</span>
          <span className="qrew-tbl-split-stat-val">
            {rows.length === 0 ? "No records" : `${formatCompactCurrency(minAmt)} – ${formatCompactCurrency(maxAmt)}`}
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
            {draftPoints.length + 1}
          </span>
        </div>
      </div>

      <AmountPointLineStage
        minAmt={lineMin}
        span={lineSpan}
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
            placeholder={`e.g. ${rows.length > 0 && dataSpan > 0 ? Math.round(minAmt + dataSpan * 0.3) : 0}`}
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
                if (addPointValue(parsed)) {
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
              if (addPointValue(parsed)) {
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
            No split points added — records stay in 1 open-ended folder (all amounts from −∞ to +∞).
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
  const [draftPoints, setDraftPoints] = useState<number[]>(() => sanitizeSplitPoints(initialPoints));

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
