"use client";

import { useSetupScope } from "@/api";
import { useCan } from "@/components/providers/AccessProvider";
import type { PermissionKey } from "@/contracts";

/**
 * Whether an office setup screen may do something. An office's own people need the screen's
 * `office.*` key; the Qrew team needs the platform module key instead (Qrew #141, #142).
 */
export function useSetupCan(
  officeKey: PermissionKey,
  kind: "read" | "update",
  tenantId: string,
  officeId: string
): boolean {
  const platform = useSetupScope() === "platform";
  return useCan(
    platform ? `platform.office.module.${kind}` : officeKey,
    platform ? { type: "platform" } : { type: "office", tenantId, officeId }
  ).allowed;
}
