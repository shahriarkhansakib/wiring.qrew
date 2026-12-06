"use client";

import React, { useEffect, useId, useRef, useState } from "react";

export type DropdownMenuEntry =
  | {
      type?: "item";
      id: string;
      label: string;
      icon?: React.ReactNode;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    }
  | {
      type: "separator";
      id: string;
    };

export interface DropdownMenuProps {
  trigger: React.ReactNode;
  items: DropdownMenuEntry[];
  align?: "left" | "right";
  className?: string;
}

export function DropdownMenu({
  trigger,
  items,
  align = "left",
  className = "",
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`qrew-ui-dropdown ${className}`.trim()}>
      <span
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        style={{ display: "inline-flex" }}
      >
        {trigger}
      </span>

      {open ? (
        <div
          id={menuId}
          role="menu"
          className={`qrew-ui-dropdown-panel qrew-ui-dropdown-panel--${align}`}
        >
          {items.map((entry) => {
            if (entry.type === "separator") {
              return <div key={entry.id} className="qrew-ui-dropdown-sep" role="separator" />;
            }
            return (
              <button
                key={entry.id}
                type="button"
                role="menuitem"
                disabled={entry.disabled}
                className={`qrew-ui-dropdown-item ${entry.danger ? "qrew-ui-dropdown-item--danger" : ""}`.trim()}
                onClick={() => {
                  if (entry.disabled) return;
                  entry.onSelect();
                  setOpen(false);
                }}
              >
                {entry.icon ? (
                  <span style={{ display: "inline-flex", alignItems: "center" }}>{entry.icon}</span>
                ) : null}
                <span>{entry.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
