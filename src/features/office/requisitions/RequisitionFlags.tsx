import React from "react";
import { Badge, QrewIcon } from "@/components/ui";
import type { RequisitionDto } from "@/contracts";

/**
 * What is unusual about a requisition, in words. Qrew sends `decidedByRequester` and
 * `approvedAboveRequest` only while the office's switch is on, so nothing shows without them.
 */
export function requisitionFlags(row: RequisitionDto): string[] {
  const flags: string[] = [];
  if (row.decidedByRequester && row.requestedBy) {
    const approved = row.decisions.some(
      (d) => d.decision === "approve" && d.decidedBy === row.requestedBy
    );
    if (approved) flags.push("Approved by requester");
    if (row.disbursedBy === row.requestedBy) flags.push("Paid out by requester");
  }
  if (row.approvedAboveRequest) flags.push("Approved above request");
  return flags;
}

export function RequisitionFlags({ row }: { row: RequisitionDto }) {
  return requisitionFlags(row).map((flag) => (
    <Badge key={flag} variant="warning">
      <QrewIcon name="alert" size={12} />
      {flag}
    </Badge>
  ));
}
