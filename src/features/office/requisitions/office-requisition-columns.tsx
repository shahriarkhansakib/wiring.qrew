"use client";

import React from "react";
import { Badge, Button, type BadgeVariant, type DataTableColumn } from "@/components/ui";
import type { CurrencyCode, RequisitionDto, RequisitionStatus } from "@/contracts";
import { formatMoneyOrNeutral } from "@/lib/money";
import styles from "../office-views.module.css";
import { RequisitionFlags, requisitionFlags } from "./RequisitionFlags";

const STATUS_BADGE: Record<RequisitionStatus, BadgeVariant> = {
  pending: "warning",
  approved: "info",
  disbursed: "success",
  rejected: "danger",
};

function shortId(id: string | null): string {
  return id ? id.slice(0, 8) : "—";
}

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
  const columns: DataTableColumn<RequisitionDto>[] = [
    {
      key: "number",
      header: "Number",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.number,
      sortValue: (row) => row.number,
      render: (row, ctx) => <span className={styles.mono}>{ctx.highlight(row.number)}</span>,
    },
    {
      key: "requestedBy",
      header: "Requester",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        row.requestedBy
          ? (memberNameById.get(row.requestedBy.toLowerCase()) ?? row.requestedBy)
          : "",
      sortValue: (row) =>
        row.requestedBy
          ? (memberNameById.get(row.requestedBy.toLowerCase()) ?? row.requestedBy)
          : "",
      render: (row, ctx) => {
        const name = row.requestedBy
          ? (memberNameById.get(row.requestedBy.toLowerCase()) ?? shortId(row.requestedBy))
          : "—";
        return ctx.highlight(name);
      },
    },
    {
      key: "fileId",
      header: "File",
      sortable: true,
      filterable: true,
      filterValue: (row) =>
        row.fileId ? (fileLabelById.get(row.fileId.toLowerCase()) ?? row.fileId) : "",
      sortValue: (row) =>
        row.fileId ? (fileLabelById.get(row.fileId.toLowerCase()) ?? row.fileId) : "",
      render: (row, ctx) =>
        row.fileId
          ? ctx.highlight(fileLabelById.get(row.fileId.toLowerCase()) ?? shortId(row.fileId))
          : "—",
    },
    {
      key: "purpose",
      header: "Purpose",
      sortable: true,
      filterable: true,
      filterValue: (row) => row.purpose,
      sortValue: (row) => row.purpose,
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
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) => formatMoneyOrNeutral(row.requestedAmountMinor, officeCurrency),
      sortValue: (row) => row.requestedAmountMinor,
      render: (row, ctx) =>
        ctx.highlight(formatMoneyOrNeutral(row.requestedAmountMinor, officeCurrency)),
    },
    {
      key: "approvedAmountMinor",
      header: "Approved",
      align: "right",
      sortable: true,
      filterable: true,
      sortType: "number",
      filterValue: (row) =>
        row.approvedAmountMinor !== null
          ? formatMoneyOrNeutral(row.approvedAmountMinor, officeCurrency)
          : "",
      sortValue: (row) => row.approvedAmountMinor ?? -1,
      render: (row, ctx) =>
        row.approvedAmountMinor !== null
          ? ctx.highlight(formatMoneyOrNeutral(row.approvedAmountMinor, officeCurrency))
          : "—",
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      filterable: true,
      filterValue: (row) => [row.status, ...requisitionFlags(row)].join(" "),
      sortValue: (row) => row.status,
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
