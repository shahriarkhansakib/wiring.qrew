"use client";

import React from "react";
import type { ClientHost } from "@/lib/client-host";
import styles from "./Auth.module.css";

/** The line above a company page's title. The `/t/{slug}` address shows on Qrew's own host only. */
export function portalEyebrow(label: string, tenantSlug: string, host: ClientHost): string {
  return host.kind === "qrew" ? `${label} · /t/${tenantSlug}` : label;
}

/** The company as the copy names it: its slug on Qrew, its display name on its own address. */
export function PortalName({
  tenantSlug,
  host,
  fallback = "this company",
}: {
  tenantSlug: string;
  host: ClientHost;
  /** What to say until the address is known. */
  fallback?: string;
}) {
  if (host.kind === "client") return <strong>{host.brand.displayName}</strong>;
  if (host.kind === "qrew") return <code className={styles.inlineCode}>{tenantSlug}</code>;
  return <>{fallback}</>;
}
