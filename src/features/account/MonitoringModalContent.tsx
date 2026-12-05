"use client";

import React from "react";
import Link from "next/link";
import { useQrewStore } from "@/components/providers/StoreProvider";
import { StatusBadge } from "@/components/ui/Badges";
import { QrewIcon } from "@/components/ui/Icons";
import { routes } from "@/lib/routes";

export function MonitoringModalContent({
  tenantId,
  onClose,
}: {
  tenantId: string;
  onClose: () => void;
}) {
  const { store } = useQrewStore();
  const tenant = store.getTenantById(tenantId);

  if (!tenant) {
    return (
      <>
        <div className="modal-body">
          <p style={{ color: "var(--text-muted)", fontSize: "13px" }}>
            Organization details are unavailable.
          </p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </>
    );
  }

  const slug = store.getTenantSlug(tenant);
  const recentLogs = store
    .getAuditLogs()
    .filter(
      (log) =>
        log.resourceId === tenant.id ||
        log.description.toLowerCase().includes(tenant.name.toLowerCase())
    )
    .slice(0, 4);

  return (
    <>
      <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <div>
            <strong style={{ fontSize: "15px", color: "var(--text-primary)" }}>{tenant.name}</strong>
            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
              Sub-platform: <code>/t/{slug}</code> · Plan: {tenant.plan}
            </div>
          </div>
          <StatusBadge status={tenant.status} />
        </div>

        <div className="account-monitor-stats">
          <div className="account-monitor-stat">
            <span className="account-monitor-stat-label">Offices</span>
            <strong className="account-monitor-stat-value">{tenant.officeCount}</strong>
          </div>
          <div className="account-monitor-stat">
            <span className="account-monitor-stat-label">Members</span>
            <strong className="account-monitor-stat-value">{tenant.memberCount}</strong>
          </div>
          <div className="account-monitor-stat">
            <span className="account-monitor-stat-label">Created</span>
            <strong className="account-monitor-stat-value" style={{ fontSize: "14px" }}>
              {tenant.createdAt}
            </strong>
          </div>
        </div>

        <div>
          <h4
            style={{
              margin: "0 0 8px",
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--text-muted)",
            }}
          >
            Recent Activity
          </h4>
          {recentLogs.length === 0 ? (
            <p style={{ margin: 0, fontSize: "12.5px", color: "var(--text-muted)" }}>
              No recent activity recorded for this organization yet.
            </p>
          ) : (
            <ul className="account-monitor-log-list">
              {recentLogs.map((log) => (
                <li key={log.id} className="account-monitor-log-item">
                  <div style={{ fontSize: "12.5px", color: "var(--text-primary)" }}>
                    <strong>{log.actor}</strong> · {log.description}
                  </div>
                  <div style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                    {log.timestamp}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="modal-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
        <Link
          href={routes.tenantSuperAdmin(tenant.id, "overview")}
          className="btn btn-secondary"
          onClick={onClose}
        >
          <QrewIcon name="activity" size={14} />
          <span>Tenant Super Admin</span>
        </Link>
        <Link href={routes.tenantPortal(slug)} className="btn btn-primary" onClick={onClose}>
          <span>Open workspace</span>
          <QrewIcon name="externalLink" size={13} />
        </Link>
      </div>
    </>
  );
}
