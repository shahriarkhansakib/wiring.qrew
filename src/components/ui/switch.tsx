"use client";

import React, { useId } from "react";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
  ariaLabel,
  className = "",
}: SwitchProps) {
  const generatedId = useId();
  const switchId = id ?? generatedId;

  return (
    <div className={`qrew-ui-switch-row ${className}`.trim()}>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ? undefined : ariaLabel}
        disabled={disabled}
        className="qrew-ui-switch"
        onClick={() => onCheckedChange(!checked)}
      >
        <span className="qrew-ui-switch-thumb" aria-hidden="true" />
      </button>
      {label || description ? (
        <label
          htmlFor={switchId}
          className={`qrew-ui-check-text ${disabled ? "qrew-ui-check-row--disabled" : ""}`}
          style={{ cursor: disabled ? "not-allowed" : "pointer" }}
        >
          {label ? <span className="qrew-ui-check-label">{label}</span> : null}
          {description ? <span className="qrew-ui-check-desc">{description}</span> : null}
        </label>
      ) : null}
    </div>
  );
}
