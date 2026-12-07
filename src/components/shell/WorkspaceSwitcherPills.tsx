"use client";

import React from "react";
import Link from "next/link";
import { Button, QrewIcon } from "@/components/ui";
import { WORKSPACE_DEMO_PRESETS, type WorkspaceDemoPreset } from "@/features/auth/demo-credentials";

interface WorkspaceSwitcherPillsProps {
  mode?: "navigate" | "select";
  selectedId?: string | null;
  onSelect?: (preset: WorkspaceDemoPreset) => void;
  ariaLabel?: string;
  className?: string;
}

export function WorkspaceSwitcherPills({
  mode = "navigate",
  selectedId = null,
  onSelect,
  ariaLabel = "Workspaces",
  className = "",
}: WorkspaceSwitcherPillsProps) {
  return (
    <div
      className={`workspace-tabs${className ? ` ${className}` : ""}`}
      role={mode === "navigate" ? "tablist" : "group"}
      aria-label={ariaLabel}
    >
      {WORKSPACE_DEMO_PRESETS.map((item) => {
        const isSelected = mode === "select" && selectedId === item.id;
        const inner = (
          <>
            {item.icon ? (
              <span className={`ws-tab-icon ${item.indicatorClass}`} aria-hidden="true">
                <QrewIcon name={item.icon} size={13} />
              </span>
            ) : (
              <span className={`ws-tab-indicator ${item.indicatorClass}`} aria-hidden="true" />
            )}
            <span className="ws-tab-text">{item.label}</span>
          </>
        );

        if (mode === "select") {
          return (
            <Button
              key={item.id}
              variant="ghost"
              size="sm"
              className={`workspace-tab${isSelected ? " active" : ""}`}
              title={`Fill demo credentials for ${item.label}`}
              aria-pressed={isSelected}
              data-testid={`demo-pill-${item.id}`}
              onClick={() => onSelect?.(item)}
            >
              {inner}
            </Button>
          );
        }

        if (item.splitLinks && item.splitLinks.length > 0) {
          return (
            <div
              key={item.id}
              className="workspace-tab workspace-tab-split"
              role="group"
              aria-label={item.title}
            >
              {item.icon ? (
                <span className={`ws-tab-icon ${item.indicatorClass}`} aria-hidden="true">
                  <QrewIcon name={item.icon} size={13} />
                </span>
              ) : (
                <span className={`ws-tab-indicator ${item.indicatorClass}`} aria-hidden="true" />
              )}
              {item.splitLinks.map((seg, idx) => (
                <React.Fragment key={seg.id}>
                  {idx > 0 ? (
                    <span className="ws-split-sep" aria-hidden="true">
                      /
                    </span>
                  ) : null}
                  <Link
                    href={seg.href}
                    className="ws-split-link"
                    role="tab"
                    title={seg.title}
                  >
                    {seg.label}
                  </Link>
                </React.Fragment>
              ))}
            </div>
          );
        }

        return (
          <Link
            key={item.id}
            href={item.href}
            className="workspace-tab"
            role="tab"
            title={item.title}
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}
