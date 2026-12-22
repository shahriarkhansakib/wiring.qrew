import type { TenantBrandDto } from "@/contracts";

/**
 * Which address the app was opened on (Qrew ADR-0012). Only `qrew` may show the Qrew brand:
 * `pending` (not looked up yet) and `unknown` (the lookup refused it) show no brand at all.
 */
export type ClientHost =
  | { kind: "qrew" }
  | { kind: "pending" }
  | { kind: "unknown" }
  | { kind: "client"; tenantSlug: string; brand: TenantBrandDto };

const DEPLOYMENT_SUFFIXES = [".vercel.app", ".github.io"];
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * Qrew's own addresses: its deployments and local development. A client address is always a
 * dotted host name (never an IP address), and `app.acme.localhost` counts as one.
 */
export function isQrewOwnHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!host.includes(".") || host.startsWith("[") || IPV4_RE.test(host)) return true;
  return DEPLOYMENT_SUFFIXES.some((suffix) => host.endsWith(suffix));
}
