import React from "react";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  variant?: AlertVariant;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

function AlertIcon({ variant }: { variant: AlertVariant }) {
  if (variant === "success") {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  if (variant === "warning" || variant === "danger") {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

export function Alert({
  variant = "info",
  title,
  description,
  action,
  className = "",
}: AlertProps) {
  const role = variant === "danger" || variant === "warning" ? "alert" : "status";

  return (
    <div role={role} className={`qrew-ui-alert qrew-ui-alert--${variant} ${className}`.trim()}>
      <div className="qrew-ui-alert-main">
        <span className="qrew-ui-alert-icon">
          <AlertIcon variant={variant} />
        </span>
        <div className="qrew-ui-alert-body">
          <div className="qrew-ui-alert-title">{title}</div>
          {description ? <div className="qrew-ui-alert-desc">{description}</div> : null}
        </div>
      </div>
      {action ? <div className="qrew-ui-alert-action">{action}</div> : null}
    </div>
  );
}
