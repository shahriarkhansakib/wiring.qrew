"use client";

import React from "react";
import { Badge, Button, type BadgeVariant, type DataTableColumn, type ServerTableSpec } from "@/components/ui";
import type { CurrencyCode, ListRequisitionsQuery, RequisitionDto, RequisitionStatus } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import styles from "../office-views.module.css";
import { RequisitionFlags } from "./RequisitionFlags";

const STATUS_BADGE: Record<RequisitionStatus, BadgeVariant> = {
  pending: "warning",
  approved: "info",
  disbursed: "success",
  rejected: "danger",
};

const shortId = (id: string) => id.slice(0, 8);

/** What `GET /requisitions` sorts and filters by, per column. */
export const REQUISITION_LIST: ServerTableSpec<ListRequisitionsQuery> = {
  sort: { number: "number", requestedAmountMinor: "amount", status: "status" },
  filters: {
    // A person has one wallet per office, and it is always the requester's.
    requestedBy: (walletId) => ({ walletId }),
    fileId: (fileId) => ({ fileId }),
    requestedAmountMinor: (amount) => ({
      minAmountMinor: Number(amount),
      maxAmountMinor: Number(amount),
    }),
    status: (status) => ({ status: status as RequisitionStatus }),
  },
};

export function buildRequisitionColumns({
  officeCurrency,
  showRequester,
  memberNameById,
  fileLabelById,
  canApprove,
  canDisburse,
  canReject,
  anyMutating,
  onApprove,
  onDisburse,
  onReject,
}: {
  officeCurrency: CurrencyCode | undefined;
  /** Off when the list holds only the viewer's own requests. */
  showRequester: boolean;
  memberNameById: ReadonlyMap<string, string>;
  fileLabelById: ReadonlyMap<string, string>;
  canApprove: boolean;
  canDisburse: boolean;
  canReject: boolean;
  anyMutating: boolean;
  onApprove: (row: RequisitionDto) => void;
  onDisburse: (row: RequisitionDto) => void;
  onReject: (row: RequisitionDto) => void;
}): DataTableColumn<RequisitionDto>[] {
  const memberName = (id: string) => memberNameById.get(id.toLowerCase()) ?? shortId(id);
  const fileName = (id: string) => fileLabelById.get(id.toLowerCase()) ?? shortId(id);

  const columns: DataTableColumn<RequisitionDto>[] = [
    {
      key: "number",
      header: "Number",
      noWrap: true,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.number)}</span>,
    },
    {
      key: "requestedBy",
      header: "Requester",
      cellFilter: (row) =>
        row.requestedBy ? { value: row.walletId, label: memberName(row.requestedBy) } : null,
      render: (row, ctx) => (row.requestedBy ? ctx.highlight(memberName(row.requestedBy)) : "—"),
    },
    {
      key: "fileId",
      header: "File",
      cellFilter: (row) => (row.fileId ? { value: row.fileId, label: fileName(row.fileId) } : null),
      render: (row) => (row.fileId ? fileName(row.fileId) : "—"),
    },
    {
      key: "purpose",
      header: "Purpose",
      render: (row, ctx) => {
        const latestDecision = row.decisions[row.decisions.length - 1];
        return (
          <div>
            <div>{ctx.highlight(row.purpose)}</div>
            {latestDecision?.reason ? (
              <div className={styles.muted}>
                {latestDecision.decision === "reject" ? "Rejected" : "Note"}: &ldquo;
                {latestDecision.reason}&rdquo;
              </div>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "requestedAmountMinor",
      header: "Requested",
      align: "right",
      noWrap: true,
      cellFilter: (row) => ({
        value: String(row.requestedAmountMinor),
        label: formatMoneyOrNeutral(row.requestedAmountMinor, officeCurrency),
      }),
      render: (row) => formatMoneyOrNeutral(row.requestedAmountMinor, officeCurrency),
    },
    {
      key: "approvedAmountMinor",
      header: "Approved",
      align: "right",
      render: (row, ctx) =>
        row.approvedAmountMinor !== null
          ? formatMoneyOrNeutral(row.approvedAmountMinor, officeCurrency)
          : "—",
    },
    {
      key: "status",
      header: "Status",
      cellFilter: (row) => ({ value: row.status, label: row.status }),
      render: (row) => (
        <div className={styles.actionsRow}>
          <Badge variant={STATUS_BADGE[row.status]}>{row.status}</Badge>
          <RequisitionFlags row={row} />
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      hideable: false,
      render: (row) => (
        <div className={styles.actionsRow}>
          {row.status === "pending" && canApprove ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={anyMutating}
              onClick={() => onApprove(row)}
            >
              Approve
            </Button>
          ) : null}
          {row.status === "approved" && canDisburse ? (
            <Button
              size="sm"
              variant="primary"
              disabled={anyMutating}
              onClick={() => onDisburse(row)}
            >
              Disburse
            </Button>
          ) : null}
          {(row.status === "pending" || row.status === "approved") && canReject ? (
            <Button
              size="sm"
              variant="danger-soft"
              disabled={anyMutating}
              onClick={() => onReject(row)}
            >
              Reject
            </Button>
          ) : null}
        </div>
      ),
    },
  ];
  return showRequester ? columns : columns.filter((column) => column.key !== "requestedBy");
}
