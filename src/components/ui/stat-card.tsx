import React from "react";

export interface StatCardProps {
  label: string;
  value: string | number;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral";
  hint?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  delta,
  deltaTone = "neutral",
  hint,
  icon,
  className = "",
}: StatCardProps) {
  return (
    <div className={`qrew-ui-stat-card ${className}`.trim()}>
      <div className="qrew-ui-stat-head">
        <span className="qrew-ui-stat-label">{label}</span>
        {icon ? <span className="qrew-ui-stat-icon">{icon}</span> : null}
      </div>
      <div className="qrew-ui-stat-value-row">
        <span className="qrew-ui-stat-value">{value}</span>
        {delta ? (
          <span className={`qrew-ui-stat-delta qrew-ui-stat-delta--${deltaTone}`}>{delta}</span>
        ) : null}
      </div>
      {hint ? <span className="qrew-ui-stat-hint">{hint}</span> : null}
    </div>
  );
}
