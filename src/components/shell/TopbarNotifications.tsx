"use client";

import React from "react";
import type { AuditLogEntry } from "@/lib/types";
import styles from "./TopbarNotifications.module.css";

interface TopbarNotificationsProps {
  popoverRef: React.RefObject<HTMLDivElement | null>;
  open: boolean;
  logs: AuditLogEntry[];
}

export function TopbarNotifications({ popoverRef, open, logs }: TopbarNotificationsProps) {
  return (
    <div
      ref={popoverRef}
      className={`${styles.notificationsPopover}${open ? ` ${styles.show}` : ""}`}
      id="notifications-popover"
    >
      <div className={styles.notificationsHeader}>
        <span className={styles.notificationsTitle}>System Activities</span>
        <span className={styles.notificationsSubtitle}>Recent Events</span>
      </div>
      <div className={styles.notificationsList} id="notifications-list">
        {logs.map((l) => (
          <div className={styles.notificationItem} key={l.id}>
            <div className={styles.notificationDesc}>
              <strong>{l.actor}</strong>: {l.description}
            </div>
            <div className={styles.notificationTime}>{l.timestamp}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
