"use client";

import React, { useId } from "react";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export function Textarea({
  id,
  label,
  hint,
  error,
  required,
  className = "",
  containerClassName = "",
  ...rest
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = `${textareaId}-hint`;
  const errorId = `${textareaId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  const classes = [
    "qrew-ui-control",
    "qrew-ui-textarea",
    error ? "qrew-ui-control--error" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={`qrew-ui-field ${containerClassName}`.trim()}>
      {label ? (
        <label htmlFor={textareaId} className="qrew-ui-field-label">
          <span>{label}</span>
          {required ? (
            <span className="qrew-ui-field-required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <textarea
        id={textareaId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={classes}
        {...rest}
      />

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
