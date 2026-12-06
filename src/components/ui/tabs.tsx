"use client";

import React, { useRef } from "react";

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

export function Tabs({
  items,
  activeId,
  onChange,
  ariaLabel = "Sections",
  className = "",
}: TabsProps) {
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;

    const currentItem = items[index];
    const currentEnabledIdx = enabled.findIndex((item) => item.id === currentItem.id);
    if (currentEnabledIdx === -1) return;

    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") {
      nextIdx = (currentEnabledIdx + 1) % enabled.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (currentEnabledIdx - 1 + enabled.length) % enabled.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = enabled.length - 1;
    }

    if (nextIdx !== null) {
      e.preventDefault();
      const target = enabled[nextIdx];
      onChange(target.id);
      btnRefs.current[target.id]?.focus();
    }
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={`qrew-ui-tabs ${className}`.trim()}>
      {items.map((item, idx) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            disabled={item.disabled}
            className="qrew-ui-tab"
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
          >
            <span>{item.label}</span>
            {item.badge !== undefined ? (
              <span className="qrew-ui-tab-badge">{item.badge}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
