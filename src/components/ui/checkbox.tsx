"use client";

import React, { useId } from "react";

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  description?: string;
  error?: string;
}

export function Checkbox({
  id,
  label,
  description,
  error,
  disabled,
  className = "",
  ...rest
}: CheckboxProps) {
  const generatedId = useId();
  const checkboxId = id ?? generatedId;
  const errorId = `${checkboxId}-error`;

  return (
    <div className="qrew-ui-field">
      <label
        htmlFor={checkboxId}
        className={`qrew-ui-check-row ${disabled ? "qrew-ui-check-row--disabled" : ""} ${className}`.trim()}
      >
        <input
          id={checkboxId}
          type="checkbox"
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="qrew-ui-checkbox"
          {...rest}
        />
        <span className="qrew-ui-check-text">
          <span className="qrew-ui-check-label">{label}</span>
          {description ? <span className="qrew-ui-check-desc">{description}</span> : null}
        </span>
      </label>
      {error ? (
        <span id={errorId} className="qrew-ui-field-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
