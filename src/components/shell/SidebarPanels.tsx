"use client";

import React from "react";
import { Button, QrewIcon, Select } from "@/components/ui";
import { useTerms } from "@/lib/terms";
import type { SidebarConfig, WorkspaceRuntimeContext } from "@/lib/workspace-config";
import styles from "./SidebarPanels.module.css";

interface SidebarContextPickerProps {
  picker: SidebarConfig["picker"];
  workspace: WorkspaceRuntimeContext["workspace"];
  collapsed: boolean;
  isCollapsedRail: boolean;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onExpand: () => void;
  onShowTooltip: (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, text: string) => void;
  onClearTooltip: () => void;
}

export function SidebarContextPicker({
  picker,
  workspace,
  collapsed,
  isCollapsedRail,
  onChange,
  onExpand,
  onShowTooltip,
  onClearTooltip,
}: SidebarContextPickerProps) {
  const t = useTerms();
  const activeOption =
    picker?.options.find((opt) => opt.value === picker?.value)?.label ||
    picker?.emptyLabel ||
    "Switch context";
  const pickerTooltip = picker
    ? picker.label
      ? `${picker.label}: ${activeOption}`
      : activeOption
    : "";
  const pickerIcon = workspace === "department" ? "layers" : "building";

  return (
    <div
      className={`${styles.sidebarContextPicker}${picker ? "" : ` ${styles.sidebarContextPickerHidden}`}${collapsed ? ` ${styles.collapsed}` : ""}`}
      id="sidebar-context-picker"
    >
      {picker ? (
        <>
          <div className={styles.sidebarContextExpanded} aria-hidden={isCollapsedRail}>
            <span
              className={`${styles.sidebarContextLabel}${picker.label ? "" : ` ${styles.sidebarContextLabelHidden}`}`}
              id="sidebar-context-label"
            >
              {picker.label}
            </span>
            <Select
              size="sm"
              className={styles.sidebarContextSelect}
              id="sidebar-context-select"
              aria-label={`Switch ${t.tenant} or ${t.office}`}
              tabIndex={isCollapsedRail ? -1 : 0}
              value={picker.value}
              onChange={onChange}
              options={
                picker.options.length > 0
                  ? picker.options.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))
                  : [
                      {
                        value: "",
                        label: picker.emptyLabel || "No items available",
                        disabled: true,
                      },
                    ]
              }
            />
          </div>
          <Button
            variant="ghost"
            size="md"
            iconOnly
            className={styles.sidebarContextIndicator}
            aria-label={`${pickerTooltip} — Expand sidebar to switch`}
            tabIndex={isCollapsedRail ? 0 : -1}
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            onMouseEnter={(e) => onShowTooltip(e, pickerTooltip)}
            onMouseLeave={onClearTooltip}
            onFocus={(e) => onShowTooltip(e, pickerTooltip)}
            onBlur={onClearTooltip}
          >
            <QrewIcon name={pickerIcon} />
          </Button>
        </>
      ) : null}
    </div>
  );
}

interface SidebarIdentityCardProps {
  identityCard: NonNullable<SidebarConfig["identityCard"]>;
  collapsed: boolean;
  isCollapsedRail: boolean;
  onExpand: () => void;
  onShowTooltip: (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, text: string) => void;
  onClearTooltip: () => void;
}

export function SidebarIdentityCard({
  identityCard,
  collapsed,
  isCollapsedRail,
  onExpand,
  onShowTooltip,
  onClearTooltip,
}: SidebarIdentityCardProps) {
  const initials =
    identityCard.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "Q";
  const tooltip = `${identityCard.name} — ${identityCard.eyebrow}`;

  return (
    <div className={`${styles.sidebarIdentityCard}${collapsed ? ` ${styles.collapsed}` : ""}`}>
      <div className={styles.sidebarIdentityExpanded} aria-hidden={isCollapsedRail}>
        <span className={styles.sidebarIdentityEyebrow}>{identityCard.eyebrow}</span>
        <strong className={styles.sidebarIdentityName}>{identityCard.name}</strong>
        <p className={styles.sidebarIdentityDesc}>{identityCard.description}</p>
      </div>
      <Button
        variant="ghost"
        size="md"
        iconOnly
        className={styles.sidebarIdentityIndicator}
        aria-label={`${tooltip} — Expand sidebar`}
        tabIndex={isCollapsedRail ? 0 : -1}
        onClick={(e) => {
          e.stopPropagation();
          onExpand();
        }}
        onMouseEnter={(e) => onShowTooltip(e, tooltip)}
        onMouseLeave={onClearTooltip}
        onFocus={(e) => onShowTooltip(e, tooltip)}
        onBlur={onClearTooltip}
      >
        <span className={styles.sidebarIdentityInitials}>{initials}</span>
      </Button>
    </div>
  );
}
