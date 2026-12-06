"use client";

import React, { useMemo, useState } from "react";
import { useUiFeedback } from "@/components/providers/UiFeedbackProvider";
import { Input, QrewIcon } from "@/components/ui";
import type { IconName } from "@/lib/types";
import { SectionHeading } from "./SectionHeading";

const QREW_ICON_NAMES: IconName[] = [
  "overview",
  "table",
  "tenants",
  "offices",
  "users",
  "roles",
  "audit",
  "search",
  "plus",
  "edit",
  "trash",
  "close",
  "chevronRight",
  "chevronLeft",
  "chevronDown",
  "arrowRight",
  "bell",
  "menu",
  "info",
  "alert",
  "power",
  "pause",
  "play",
  "phone",
  "check",
  "refresh",
  "reset",
  "settings",
  "building",
  "building2",
  "department",
  "file",
  "dollar",
  "shield",
  "invoice",
  "activity",
  "layers",
  "globe",
  "folder",
  "folderClosed",
  "folderOpen",
  "mapPin",
  "expand",
  "collapse",
  "moreHorizontal",
  "moreVertical",
  "archive",
  "sun",
  "moon",
  "palette",
  "eye",
  "camera",
  "grid",
  "list",
  "star",
  "minus",
];

export function IconsSection() {
  const { showToast } = useUiFeedback();
  const [query, setQuery] = useState("");

  const filteredIcons = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return QREW_ICON_NAMES;
    return QREW_ICON_NAMES.filter((name) => name.toLowerCase().includes(q));
  }, [query]);

  const copyIconSnippet = async (name: IconName) => {
    const snippet = `<QrewIcon name="${name}" />`;
    try {
      await navigator.clipboard.writeText(snippet);
      showToast(`Copied ${snippet}`, "info", 1800);
    } catch {
      showToast(snippet, "info", 1800);
    }
  };

  return (
    <section id="icons" className="design-ref-section" aria-labelledby="icons-heading">
      <SectionHeading
        id="icons-heading"
        title="Icons"
        info="All QrewIcon symbols. Click any icon tile to copy its JSX snippet."
        rightSlot={
          <div className="design-icon-filter">
            <Input
              size="sm"
              placeholder="Filter icons..."
              aria-label="Filter icons"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leftIcon={<QrewIcon name="search" size={14} />}
            />
          </div>
        }
      />

      {filteredIcons.length === 0 ? (
        <div style={{ fontSize: "13px", color: "var(--text-muted)", padding: "8px 0" }}>
          No icons match &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="design-icon-grid">
          {filteredIcons.map((name) => (
            <button
              key={name}
              type="button"
              className="design-icon-tile"
              onClick={() => void copyIconSnippet(name)}
              title={`Copy <QrewIcon name="${name}" />`}
            >
              <QrewIcon name={name} size={18} />
              <span className="design-icon-name">{name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
