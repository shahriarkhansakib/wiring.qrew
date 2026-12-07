"use client";

import React, { useMemo, useState } from "react";
import { Button, Modal } from "@/components/ui";
import type { ExpenseRecord } from "@/lib/types";
import { parseExpenseDateParts } from "./grouping";
import { DATE_DEPTH_OPTIONS, type DateDepth } from "./types";
import "./table-modals.css";

interface DateDepthModalProps {
  open: boolean;
  rows: ExpenseRecord[];
  initialDepth: DateDepth;
  onClose: () => void;
  onApply: (nextDepth: DateDepth) => void;
}

/** Modal dialog allowing users to choose how deep Date grouping descends (Year, Month, or Date). */
export function DateDepthModal({
  open,
  rows,
  initialDepth,
  onClose,
  onApply,
}: DateDepthModalProps) {
  const [draftDepth, setDraftDepth] = useState<DateDepth>(initialDepth);

  const selectedOpt = DATE_DEPTH_OPTIONS.find((d) => d.id === draftDepth) || DATE_DEPTH_OPTIONS[2];
  const railWidthPct = draftDepth === "year" ? 0 : draftDepth === "month" ? 50 : 100;

  const stats = useMemo(() => {
    const years = new Set<string>();
    const months = new Set<string>();
    const dates = new Set<string>();
    rows.forEach((r) => {
      const p = parseExpenseDateParts(r.date);
      years.add(p.year);
      months.add(`${p.year}::${p.monthIndex}`);
      dates.add(`${p.year}::${p.monthIndex}::${p.dayNum}::${p.dateLabel}`);
    });
    return { years: years.size, months: months.size, dates: dates.size };
  }, [rows]);

  const structureSummary =
    draftDepth === "year"
      ? `${stats.years} ${stats.years === 1 ? "year" : "years"} (records open under each Year)`
      : draftDepth === "month"
      ? `${stats.years} ${stats.years === 1 ? "year" : "years"} · ${stats.months} ${stats.months === 1 ? "month" : "months"} (records open under each Month)`
      : `${stats.years} ${stats.years === 1 ? "year" : "years"} · ${stats.months} ${stats.months === 1 ? "month" : "months"} · ${stats.dates} ${stats.dates === 1 ? "date" : "dates"}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Date Grouping Depth"
      size="md"
      bareBody
      footer={
        <div className="qrew-tbl-modal-footer">
          <Button
            type="button"
            variant="secondary"
            id="btn-reset-date-depth"
            disabled={draftDepth === "date"}
            onClick={() => setDraftDepth("date")}
          >
            Reset (Date)
          </Button>
          <div className="qrew-tbl-modal-footer-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              id="btn-apply-date-depth"
              onClick={() => onApply(draftDepth)}
            >
              Apply Depth
            </Button>
          </div>
        </div>
      }
    >
      <div id="date-depth-modal" className="qrew-tbl-split-scroll">
        <p className="qrew-tbl-split-subtitle">
          Choose the deepest date level for Tree &amp; Folder views. Expanding the selected level opens its records directly.
        </p>

        <div className="qrew-tbl-split-summary-grid">
          <div className="qrew-tbl-split-stat-card">
            <span className="qrew-tbl-split-stat-label">Deepest Level</span>
            <span className="qrew-tbl-split-stat-val" id="date-depth-summary-level">
              {selectedOpt.label}
            </span>
          </div>
          <div className="qrew-tbl-split-stat-card">
            <span className="qrew-tbl-split-stat-label">Tree Levels</span>
            <span className="qrew-tbl-split-stat-val" id="date-depth-summary-count">
              {selectedOpt.levelNum} {selectedOpt.levelNum === 1 ? "Level" : "Levels"}
            </span>
          </div>
          <div className="qrew-tbl-split-stat-card is-accent">
            <span className="qrew-tbl-split-stat-label">Records Open At</span>
            <span className="qrew-tbl-split-stat-val">{selectedOpt.label}</span>
          </div>
        </div>

        <div className="qrew-tbl-depth-stepper-card">
          <div className="qrew-tbl-depth-track-wrap">
            <div className="qrew-tbl-depth-rail" aria-hidden="true">
              <div
                className="qrew-tbl-depth-rail-fill"
                style={{ "--local-width": `${railWidthPct}%` }}
              />
            </div>
            {DATE_DEPTH_OPTIONS.map((opt) => {
              const isSelected = draftDepth === opt.id;
              const isReached = opt.levelNum <= selectedOpt.levelNum;
              return (
                <Button
                  key={opt.id}
                  type="button"
                  variant="ghost"
                  id={`btn-depth-${opt.id}`}
                  data-depth={opt.id}
                  className={`qrew-tbl-depth-step-btn${isReached ? " is-reached" : ""}${isSelected ? " is-selected" : ""}`}
                  onClick={() => setDraftDepth(opt.id)}
                >
                  <span className="qrew-tbl-depth-step-level">Level {opt.levelNum}</span>
                  <span className="qrew-tbl-depth-step-name">{opt.label}</span>
                  <span className="qrew-tbl-depth-step-desc">{opt.desc}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="qrew-tbl-split-preview-head">Resulting Structure</div>
          <div className="qrew-tbl-split-preview-card" id="date-depth-preview-card">
            <div className="qrew-tbl-split-preview-top">
              <span className="qrew-tbl-split-preview-swatch qrew-tbl-split-color-0" />
              <span>{selectedOpt.pathText}</span>
            </div>
            <div className="qrew-tbl-split-preview-meta">
              <span>{structureSummary}</span>
              <strong>{rows.length} records</strong>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
