import React from "react";
import { PageHeader } from "./page-header";

export { EmptyState, type EmptyStateProps } from "./empty-state";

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
  /** `null` when the member holds no role. */
  roleName: string | null;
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
      <span>{roleName ?? "No role"}</span>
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

export function BlankTitledPage({ title }: { title: string }) {
  return <PageHeader title={title} />;
}
