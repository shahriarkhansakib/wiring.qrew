import React from "react";

export type BadgeVariant =
  | "neutral"
  | "accent"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "mono";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  dot?: boolean;
}

export function Badge({
  variant = "neutral",
  dot = false,
  className = "",
  children,
  ...rest
}: BadgeProps) {
  return (
    <span className={`qrew-ui-badge qrew-ui-badge--${variant} ${className}`.trim()} {...rest}>
      {dot ? <span className="qrew-ui-badge-dot" aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
