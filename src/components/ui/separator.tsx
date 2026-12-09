import React from "react";

export interface SeparatorProps {
  orientation?: "horizontal" | "vertical";
  label?: string;
  className?: string;
}

export function Separator({
  orientation = "horizontal",
  label,
  className = "",
}: SeparatorProps) {
  if (orientation === "vertical") {
    return (
      <span
        role="separator"
        aria-orientation="vertical"
        className={`qrew-ui-separator--vertical ${className}`.trim()}
      />
    );
  }

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      className={`qrew-ui-separator ${className}`.trim()}
    >
      <span className="qrew-ui-separator-line" />
      {label ? <span>{label}</span> : null}
      {label ? <span className="qrew-ui-separator-line" /> : null}
    </div>
  );
}
