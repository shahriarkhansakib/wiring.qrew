import type { AuditLogEntry } from "../../types/access";
import { uuidV7 } from "../../uuid-v7";
import type { StoreContext } from "../context";

export function getAuditLogs(ctx: StoreContext): AuditLogEntry[] {
  return [...ctx.data.auditLogs].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  );
}

export function getAuditLogsByTenant(ctx: StoreContext, tenantId?: string | null): AuditLogEntry[] {
  const tenantOffices = ctx.data.offices.filter((o) => o.tenantId === tenantId).map((o) => o.id);
  return getAuditLogs(ctx).filter(
    (log) => log.resourceId === tenantId || tenantOffices.includes(log.resourceId),
  );
}

export function getAuditLogsByOffice(ctx: StoreContext, officeId: string): AuditLogEntry[] {
  return getAuditLogs(ctx).filter(
    (log) =>
      log.resourceId === officeId ||
      (log.description && log.description.toLowerCase().includes(officeId.toLowerCase())),
  );
}

export function addAuditLog(
  ctx: StoreContext,
  actor: string | undefined,
  action: string,
  resourceType: string,
  resourceId: string,
  description: string,
): AuditLogEntry {
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours(),
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const newLog: AuditLogEntry = {
    id: uuidV7(),
    actor: actor || ctx.data.currentUser.name,
    action,
    resourceType,
    resourceId,
    description,
    timestamp,
  };

  ctx.data.auditLogs.unshift(newLog);
  if (ctx.data.auditLogs.length > 200) {
    ctx.data.auditLogs.pop();
  }

  ctx.save();
  return newLog;
}
