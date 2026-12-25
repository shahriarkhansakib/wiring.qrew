"use client";

import { useCan } from "@/components/providers/AccessProvider";

/**
 * Whether the person sees everyone's requisitions or only their own. Deciding on requests needs
 * them all, so those who approve, reject or disburse see them too (as Qrew does).
 */
export function useSeesEveryRequisition(scope: {
  type: "office";
  tenantId: string;
  officeId: string;
}): boolean {
  const readAll = useCan("office.requisition.read_all", scope).allowed;
  const approve = useCan("office.requisition.approve", scope).allowed;
  const reject = useCan("office.requisition.reject", scope).allowed;
  const disburse = useCan("office.requisition.disburse", scope).allowed;
  return readAll || approve || reject || disburse;
}
