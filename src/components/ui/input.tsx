"use client";

import React, { useId } from "react";

export type InputSize = "sm" | "md" | "lg";

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  ref?: React.Ref<HTMLInputElement>;
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  size?: InputSize;
  containerClassName?: string;
}

export function Input({
  ref,
  id,
  label,
  hint,
  error,
  leftIcon,
  rightSlot,
  size = "md",
  required,
  className = "",
  containerClassName = "",
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  const inputClasses = [
    "qrew-ui-control",
    `qrew-ui-control--${size}`,
    leftIcon ? "qrew-ui-control--with-left-icon" : "",
    rightSlot ? "qrew-ui-control--with-right-slot" : "",
    error ? "qrew-ui-control--error" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`qrew-ui-field ${containerClassName}`.trim()}>
      {label ? (
        <label htmlFor={inputId} className="qrew-ui-field-label">
          <span>{label}</span>
          {required ? (
            <span className="qrew-ui-field-required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="qrew-ui-input-wrap">
        {leftIcon ? (
          <span className="qrew-ui-input-icon" aria-hidden="true">
            {leftIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClasses}
          {...rest}
        />
        {rightSlot ? <span className="qrew-ui-input-right">{rightSlot}</span> : null}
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
