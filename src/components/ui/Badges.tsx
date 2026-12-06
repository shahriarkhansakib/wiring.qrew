import React from "react";
import { QrewIcon } from "./Icons";

export function StatusBadge({ status }: { status?: string }) {
  const s = (status || "Active").toLowerCase();
  let cls = "badge-suspended";
  if (s === "active") cls = "badge-active";
  else if (s === "trial") cls = "badge-trial";
  else if (s === "pending") cls = "badge-pending";
  else if (s === "expired") cls = "badge-expired";
  else if (s === "suspended") cls = "badge-suspended";
  else if (s === "cancelled") cls = "badge-cancelled";

  return (
    <span className={`badge ${cls}`}>
      <span className="badge-dot" />
      {status || "Active"}
    </span>
  );
}

export function RoleBadge({
  roleName,
  level = "tenant",
  color,
}: {
  roleName: string;
  level?: string;
  color?: string | null;
}) {
  return (
    <span className={`badge-role ${level}`} style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-1-5)" }}>
      {color ? (
        <span
          aria-hidden="true"
          style={{
            width: "var(--space-2)",
            height: "var(--space-2)",
            borderRadius: "var(--radius-full)",
            backgroundColor: color,
            flexShrink: 0,
          }}
        />
      ) : null}
      <span>{roleName}</span>
    </span>
  );
}

export function ActionBadge({ action }: { action: string }) {
  let cls = "action-update";
  if (action.includes("CREATE") || action.includes("ADD")) cls = "action-create";
  if (action.includes("DELETE") || action.includes("REMOVE")) cls = "action-delete";
  if (action.includes("STATUS")) cls = "action-status";

  return <span className={`badge-action ${cls}`}>{action}</span>;
}

export function EmptyState({
  title = "No records found",
  description = "There are no items matching this criteria.",
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">
        <QrewIcon name="info" />
      </div>
      <div className="empty-title">{title}</div>
      <div className="empty-desc">{description}</div>
      {action ? <div style={{ marginTop: "var(--space-1-5)" }}>{action}</div> : null}
    </div>
  );
}

export function BlankTitledPage({ title }: { title: string }) {
  return (
    <div className="page-header" style={{ marginBottom: "var(--space-6)" }}>
      <div className="page-title-group">
        <h1
          className="page-title"
          style={{
            fontSize: "var(--type-h1-size)",
            lineHeight: "var(--type-h1-lh)",
            fontWeight: "var(--weight-bold)",
            color: "var(--text-primary)",
            margin: 0,
          }}
        >
          {title}
        </h1>
      </div>
    </div>
  );
}
