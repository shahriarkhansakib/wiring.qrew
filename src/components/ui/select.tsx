"use client";

import React, { useId } from "react";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "size"> {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
  size?: "sm" | "md" | "lg";
  containerClassName?: string;
}

export function Select({
  id,
  label,
  hint,
  error,
  options,
  size = "md",
  required,
  className = "",
  containerClassName = "",
  children,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const hintId = `${selectId}-hint`;
  const errorId = `${selectId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  const selectClasses = [
    "qrew-ui-control",
    "qrew-ui-select",
    `qrew-ui-control--${size}`,
    error ? "qrew-ui-control--error" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`qrew-ui-field ${containerClassName}`.trim()}>
      {label ? (
        <label htmlFor={selectId} className="qrew-ui-field-label">
          <span>{label}</span>
          {required ? (
            <span className="qrew-ui-field-required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="qrew-ui-select-wrap">
        <select
          id={selectId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={selectClasses}
          {...rest}
        >
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <span className="qrew-ui-select-chevron" aria-hidden="true">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </div>

      {error ? (
        <span id={errorId} className="qrew-ui-field-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span id={hintId} className="qrew-ui-field-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
